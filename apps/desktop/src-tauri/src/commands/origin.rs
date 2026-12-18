//! Where a file came from, as the system recorded it when the file arrived: Windows' Mark of the Web (the
//! `Zone.Identifier` stream) and macOS' `kMDItemWhereFroms` with its quarantine flag. Read only: nothing is ever written
//! to the file or its streams. The contents are another program's text, so at most `MAX_STREAM` bytes are read, each
//! address is capped and stripped of control characters, and nothing here opens an address. They are signals, never
//! proof: any program can strip or write them.

use crate::commands::fs::off_main_shell;
use crate::error::ShellError;
use crate::scope::{self, Need, OpenedSet};
use serde::Serialize;
use std::path::Path;
use std::sync::RwLock;

/// The most bytes read from a stream or an attribute.
#[cfg(any(windows, target_os = "macos", test))]
const MAX_STREAM: usize = 4096;
/// The longest address kept, in characters.
#[cfg(any(windows, target_os = "macos", test))]
const MAX_URL: usize = 1024;
/// The most addresses `kMDItemWhereFroms` gives back.
#[cfg(any(target_os = "macos", test))]
const MAX_FROMS: usize = 4;

#[derive(Debug, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FileOrigin {
    /// Windows' security zone: 0 this computer, 1 local intranet, 2 trusted sites, 3 the internet, 4 restricted.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub zone_id: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub host_url: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub referrer_url: Option<String>,
    /// macOS' `kMDItemWhereFroms`: the address, then the page that linked to it.
    pub where_froms: Vec<String>,
    /// macOS: the file carries the quarantine flag.
    pub quarantined: bool,
    /// macOS: the program that put the flag there (the browser).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub quarantine_agent: Option<String>,
}

impl FileOrigin {
    fn is_empty(&self) -> bool {
        self.zone_id.is_none()
            && self.host_url.is_none()
            && self.referrer_url.is_none()
            && self.where_froms.is_empty()
            && !self.quarantined
    }
}

/// Bidirectional controls and zero-width characters: they can make an address read as another one.
#[cfg(any(windows, target_os = "macos", test))]
fn hides_order(c: char) -> bool {
    matches!(c, '\u{202A}'..='\u{202E}' | '\u{2066}'..='\u{2069}' | '\u{200B}'..='\u{200F}' | '\u{FEFF}')
}

/// Text from outside, kept short and without control characters (which could forge a line in the facts).
#[cfg(any(windows, target_os = "macos", test))]
fn tidy(text: &str) -> String {
    text.chars()
        .filter(|c| !c.is_control() && !hides_order(*c))
        .take(MAX_URL)
        .collect::<String>()
        .trim()
        .to_string()
}

/// The stream's text: UTF-8 (with or without a byte order mark) or UTF-16 with one.
#[cfg(any(windows, test))]
fn stream_text(bytes: &[u8]) -> String {
    if let Some(rest) = bytes.strip_prefix(&[0xFF, 0xFE]) {
        return utf16_lossy(rest, false);
    }
    if let Some(rest) = bytes.strip_prefix(&[0xFE, 0xFF]) {
        return utf16_lossy(rest, true);
    }
    let rest = bytes.strip_prefix(&[0xEF, 0xBB, 0xBF]).unwrap_or(bytes);
    String::from_utf8_lossy(rest).into_owned()
}

/// UTF-16 text in either byte order; a stray last byte is dropped.
#[cfg(any(windows, target_os = "macos", test))]
fn utf16_lossy(bytes: &[u8], big_endian: bool) -> String {
    let units: Vec<u16> = bytes
        .as_chunks::<2>()
        .0
        .iter()
        .map(|p| {
            if big_endian {
                u16::from_be_bytes(*p)
            } else {
                u16::from_le_bytes(*p)
            }
        })
        .collect();
    String::from_utf16_lossy(&units)
}

/// A `Zone.Identifier` stream's `[ZoneTransfer]` keys. INI-like: CRLF or LF, maybe a byte order mark, keys in any case.
#[cfg(any(windows, test))]
pub fn parse_zone_identifier(bytes: &[u8]) -> FileOrigin {
    let text = stream_text(&bytes[..bytes.len().min(MAX_STREAM)]);
    let mut out = FileOrigin::default();
    let mut in_transfer = false;
    for line in text.lines() {
        let line = line.trim();
        if let Some(name) = line.strip_prefix('[').and_then(|l| l.strip_suffix(']')) {
            in_transfer = name.trim().eq_ignore_ascii_case("ZoneTransfer");
            continue;
        }
        if !in_transfer {
            continue;
        }
        let Some((key, value)) = line.split_once('=') else {
            continue;
        };
        let value = value.trim();
        match key.trim().to_ascii_lowercase().as_str() {
            "zoneid" => out.zone_id = value.parse::<u32>().ok().filter(|z| *z <= 4),
            "hosturl" if !value.is_empty() => out.host_url = Some(tidy(value)),
            "referrerurl" if !value.is_empty() => out.referrer_url = Some(tidy(value)),
            _ => {}
        }
    }
    out
}

/// A binary property list's top-level array of strings (what `kMDItemWhereFroms` holds). Anything else, or anything
/// that does not fit the bytes it came from, gives nothing.
#[cfg(any(target_os = "macos", test))]
pub fn parse_where_froms(data: &[u8]) -> Vec<String> {
    fn be(bytes: &[u8]) -> Option<usize> {
        if bytes.len() > 8 {
            return None;
        }
        let mut n: u64 = 0;
        for b in bytes {
            n = (n << 8) | u64::from(*b);
        }
        usize::try_from(n).ok()
    }
    // The object at `at`: its marker's high nibble and its length (read past an int object when the nibble is 15).
    fn head(data: &[u8], at: usize) -> Option<(u8, usize, usize)> {
        let marker = *data.get(at)?;
        let (kind, nibble) = (marker >> 4, usize::from(marker & 0x0F));
        if nibble != 0x0F || !matches!(kind, 0x5 | 0x6 | 0xA) {
            return Some((kind, nibble, at.checked_add(1)?));
        }
        let int = *data.get(at.checked_add(1)?)?;
        if int >> 4 != 0x1 {
            return None;
        }
        let width = 1usize << (int & 0x0F);
        let from = at.checked_add(2)?;
        let to = from.checked_add(width)?;
        let len = be(data.get(from..to)?)?;
        Some((kind, len, to))
    }
    fn go(data: &[u8]) -> Option<Vec<String>> {
        if data.len() < 8 + 32 || !data.starts_with(b"bplist00") {
            return None;
        }
        let trailer = &data[data.len() - 32..];
        let (offset_size, ref_size) = (usize::from(trailer[6]), usize::from(trailer[7]));
        let count = be(&trailer[8..16])?;
        let top = be(&trailer[16..24])?;
        let table = be(&trailer[24..32])?;
        if !(1..=8).contains(&offset_size) || !(1..=8).contains(&ref_size) || top >= count {
            return None;
        }
        let object_at = |index: usize| -> Option<usize> {
            let at = table.checked_add(index.checked_mul(offset_size)?)?;
            be(data.get(at..at.checked_add(offset_size)?)?)
        };
        let (kind, len, body) = head(data, object_at(top)?)?;
        if kind != 0xA {
            return None;
        }
        let mut out = Vec::new();
        for i in 0..len.min(MAX_FROMS) {
            let from = i.checked_mul(ref_size)?.checked_add(body)?;
            let r = be(data.get(from..from.checked_add(ref_size)?)?)?;
            if r >= count {
                return None;
            }
            let (kind, n, start) = head(data, object_at(r)?)?;
            let text = match kind {
                0x5 => {
                    String::from_utf8_lossy(data.get(start..start.checked_add(n)?)?).into_owned()
                }
                0x6 => utf16_lossy(
                    data.get(start..start.checked_add(n.checked_mul(2)?)?)?,
                    true,
                ),
                _ => continue,
            };
            let text = tidy(&text);
            if !text.is_empty() {
                out.push(text);
            }
        }
        Some(out)
    }
    go(data).unwrap_or_default()
}

/// The program named in a `com.apple.quarantine` value (`flags;time;agent;uuid`).
#[cfg(any(target_os = "macos", test))]
pub fn parse_quarantine(value: &[u8]) -> Option<String> {
    let text = String::from_utf8_lossy(&value[..value.len().min(MAX_STREAM)]).into_owned();
    let agent = tidy(text.split(';').nth(2)?);
    (!agent.is_empty()).then_some(agent)
}

#[cfg(windows)]
fn read_origin(canonical: &Path) -> Option<FileOrigin> {
    use std::io::Read;
    if !canonical.metadata().ok()?.is_file() {
        return None;
    }
    let mut stream = canonical.as_os_str().to_os_string();
    stream.push(":Zone.Identifier");
    let file = std::fs::File::open(stream).ok()?;
    let mut bytes = Vec::new();
    file.take(MAX_STREAM as u64).read_to_end(&mut bytes).ok()?;
    Some(parse_zone_identifier(&bytes))
}

#[cfg(target_os = "macos")]
fn read_origin(canonical: &Path) -> Option<FileOrigin> {
    use std::ffi::CString;
    use std::os::unix::ffi::OsStrExt;
    if !canonical.metadata().ok()?.is_file() {
        return None;
    }
    let path = CString::new(canonical.as_os_str().as_bytes()).ok()?;
    let attribute = |name: &str| -> Option<Vec<u8>> {
        let name = CString::new(name).ok()?;
        let mut buf = vec![0u8; MAX_STREAM];
        // Read only; a value longer than the buffer fails (ERANGE) and is left unread.
        let n = unsafe {
            libc::getxattr(
                path.as_ptr(),
                name.as_ptr(),
                buf.as_mut_ptr().cast(),
                buf.len(),
                0,
                libc::XATTR_NOFOLLOW,
            )
        };
        let n = usize::try_from(n).ok()?;
        buf.truncate(n);
        Some(buf)
    };
    let mut out = FileOrigin::default();
    if let Some(plist) = attribute("com.apple.metadata:kMDItemWhereFroms") {
        out.where_froms = parse_where_froms(&plist);
    }
    if let Some(flag) = attribute("com.apple.quarantine") {
        out.quarantined = true;
        out.quarantine_agent = parse_quarantine(&flag);
    }
    Some(out)
}

#[cfg(not(any(windows, target_os = "macos")))]
fn read_origin(_canonical: &Path) -> Option<FileOrigin> {
    None
}

/// `file_origin`'s body: nothing for a path out of reach or not there, and nothing when the system recorded nothing.
pub fn file_origin_in(
    set: &RwLock<OpenedSet>,
    path: &str,
) -> Result<Option<FileOrigin>, ShellError> {
    let canonical = match scope::check(set, path, Need::Read) {
        Err(e) if e.code == "not-found" => return Ok(None),
        Err(e) => return Err(e),
        Ok(c) => c,
    };
    Ok(read_origin(&canonical).filter(|o| !o.is_empty()))
}

#[tauri::command]
pub async fn file_origin(path: String) -> Result<Option<FileOrigin>, ShellError> {
    off_main_shell(&path.clone(), move || {
        file_origin_in(crate::scope::opened(), &path)
    })
    .await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn zone_identifier_with_crlf_and_bom() {
        let text = "\u{feff}[ZoneTransfer]\r\nZoneId=3\r\nReferrerUrl=https://claude.ai/chat/1\r\nHostUrl=https://claude.ai/download/page.html\r\n";
        let o = parse_zone_identifier(text.as_bytes());
        assert_eq!(o.zone_id, Some(3));
        assert_eq!(
            o.host_url.as_deref(),
            Some("https://claude.ai/download/page.html")
        );
        assert_eq!(o.referrer_url.as_deref(), Some("https://claude.ai/chat/1"));
    }

    #[test]
    fn zone_identifier_plain_lf_keys_any_case_other_sections_ignored() {
        let o = parse_zone_identifier(b"[Other]\nHostUrl=https://no.example/\n[zonetransfer]\nzoneid=2\nHOSTURL=about:internet\n");
        assert_eq!(o.zone_id, Some(2));
        assert_eq!(o.host_url.as_deref(), Some("about:internet"));
        assert_eq!(o.referrer_url, None);
    }

    #[test]
    fn zone_identifier_utf16_and_bad_values() {
        let mut bytes = vec![0xFF, 0xFE];
        for u in "[ZoneTransfer]\r\nZoneId=9\r\nHostUrl=https://a.example/\r\n".encode_utf16() {
            bytes.extend_from_slice(&u.to_le_bytes());
        }
        let o = parse_zone_identifier(&bytes);
        assert_eq!(o.zone_id, None, "a zone past 4 is not a zone");
        assert_eq!(o.host_url.as_deref(), Some("https://a.example/"));
        assert!(parse_zone_identifier(b"").is_empty());
        assert!(parse_zone_identifier(b"\xff\x00garbage\x01").is_empty());
    }

    #[test]
    fn zone_identifier_strips_controls_and_caps_length() {
        let long = "x".repeat(3000);
        let text = format!("[ZoneTransfer]\nHostUrl=https://a.example/\u{7}\u{1b}[31m{long}\n");
        let o = parse_zone_identifier(text.as_bytes());
        let host = o.host_url.unwrap();
        assert!(!host.chars().any(char::is_control));
        assert!(host.chars().count() <= MAX_URL);
    }

    #[test]
    fn where_froms_bplist() {
        // bplist00, an array of two ASCII strings, then the offset table and trailer.
        let mut data = b"bplist00".to_vec();
        let a = data.len();
        data.extend_from_slice(&[0xA2, 0x01, 0x02]);
        let s1 = data.len();
        let u1 = b"https://claude.ai/x.html";
        data.extend_from_slice(&[0x5F, 0x10, u1.len() as u8]);
        data.extend_from_slice(u1);
        let s2 = data.len();
        let u2 = "https://claude.ai/é";
        let units: Vec<u16> = u2.encode_utf16().collect();
        data.extend_from_slice(&[0x6F, 0x10, units.len() as u8]);
        for u in &units {
            data.extend_from_slice(&u.to_be_bytes());
        }
        let table = data.len();
        data.extend_from_slice(&[a as u8, s1 as u8, s2 as u8]);
        let mut trailer = [0u8; 32];
        trailer[6] = 1;
        trailer[7] = 1;
        trailer[15] = 3;
        trailer[23] = 0;
        trailer[31] = table as u8;
        data.extend_from_slice(&trailer);
        assert_eq!(
            parse_where_froms(&data),
            vec![
                "https://claude.ai/x.html".to_string(),
                "https://claude.ai/é".to_string()
            ]
        );
    }

    #[test]
    fn where_froms_refuses_what_does_not_fit() {
        assert!(parse_where_froms(b"").is_empty());
        assert!(
            parse_where_froms(b"not a plist at all, but long enough to have a trailer in it")
                .is_empty()
        );
        let mut broken = b"bplist00".to_vec();
        broken.extend_from_slice(&[0u8; 40]);
        assert!(parse_where_froms(&broken).is_empty());
    }

    #[test]
    fn tidy_strips_bidi_and_zero_width() {
        assert_eq!(
            tidy("a\u{202E}b\u{2066}c\u{200B}d\u{200F}e\u{FEFF}f"),
            "abcdef"
        );
    }

    #[test]
    fn where_froms_hostile_shapes_do_not_panic() {
        let build = |offset_size: u8, count: u64, top: u64, table: u64, body: &[u8]| {
            let mut d = b"bplist00".to_vec();
            d.extend_from_slice(body);
            let mut t = [0u8; 32];
            t[6] = offset_size;
            t[7] = 1;
            t[8..16].copy_from_slice(&count.to_be_bytes());
            t[16..24].copy_from_slice(&top.to_be_bytes());
            t[24..32].copy_from_slice(&table.to_be_bytes());
            d.extend_from_slice(&t);
            d
        };
        assert!(parse_where_froms(&build(8, 1, 0, u64::MAX, &[0xA1, 0])).is_empty());
        assert!(parse_where_froms(&build(8, 1, 0, u64::MAX - 3, &[0xA1, 0])).is_empty());
        assert!(parse_where_froms(&build(8, u64::MAX, u64::MAX - 1, 8, &[0xA1, 0])).is_empty());
        assert!(parse_where_froms(&build(8, 2, 1, u64::MAX / 8, &[0xA1, 0])).is_empty());
        // An array whose length is an int object of 2^3 bytes, all ones.
        let mut huge = vec![0xAF, 0x13];
        huge.extend_from_slice(&[0xFF; 8]);
        assert!(parse_where_froms(&build(1, 1, 0, 8, &huge)).is_empty());
        // A string whose length is huge.
        let mut s = vec![0xAF, 0x13];
        s.extend_from_slice(&u64::MAX.to_be_bytes());
        assert!(parse_where_froms(&build(1, 1, 0, 8, &s)).is_empty());
    }

    #[test]
    fn quarantine_names_the_program() {
        assert_eq!(
            parse_quarantine(b"0083;5f3c1a2b;Safari;0A1B-2C3D").as_deref(),
            Some("Safari")
        );
        assert_eq!(parse_quarantine(b"0083;5f3c1a2b"), None);
    }

    #[cfg(windows)]
    #[test]
    fn reads_a_real_stream_and_writes_nothing() {
        let dir = std::env::temp_dir().join(format!("marxy-origin-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let file = dir.join("page.html");
        std::fs::write(&file, "<p>hi</p>").unwrap();
        assert!(read_origin(&file).is_none(), "no stream: nothing");
        let stream = format!("{}:Zone.Identifier", file.display());
        if std::fs::write(
            &stream,
            "[ZoneTransfer]\r\nZoneId=3\r\nHostUrl=https://claude.ai/d\r\n",
        )
        .is_err()
        {
            let _ = std::fs::remove_dir_all(&dir);
            return; // a volume without streams
        }
        let o = read_origin(&file).unwrap();
        assert_eq!(o.zone_id, Some(3));
        assert_eq!(o.host_url.as_deref(), Some("https://claude.ai/d"));
        assert_eq!(std::fs::read(&file).unwrap(), b"<p>hi</p>");
        let _ = std::fs::remove_dir_all(&dir);
    }
}
