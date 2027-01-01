//! The gzip and Zstandard decoders, held to what each stream says of itself, so a damaged or a cut one is an error where
//! it ends and never passes for whole: gzip's members one after another, with what follows the last one left alone, as
//! `gzip` leaves it; and a Zstandard frame's own checksum and length, which the decoder reads past without a word.

use std::io::{self, BufRead, Read};

use flate2::bufread::GzDecoder;
use ruzstd::decoding::{errors::FrameDecoderError, StreamingDecoder};

/// Every member of a gzip stream. Bytes after the last that begin no member (a tape's zeros, a stray newline) are not
/// its data, where flate2's own reader of many members calls them a bad header.
pub struct GzMembers<R> {
    /// `None` once the last member has ended.
    member: Option<GzDecoder<R>>,
}

impl<R: BufRead> GzMembers<R> {
    pub fn new(source: R) -> Self {
        Self {
            member: Some(GzDecoder::new(source)),
        }
    }
}

impl<R: BufRead> Read for GzMembers<R> {
    fn read(&mut self, buf: &mut [u8]) -> io::Result<usize> {
        if buf.is_empty() {
            return Ok(0);
        }
        loop {
            let Some(member) = self.member.as_mut() else {
                return Ok(0);
            };
            let n = member.read(buf)?;
            if n > 0 {
                return Ok(n);
            }
            let Some(mut rest) = self.member.take().map(GzDecoder::into_inner) else {
                return Ok(0);
            };
            if rest.fill_buf()?.first() == Some(&0x1f) {
                self.member = Some(GzDecoder::new(rest));
            }
        }
    }
}

/// One Zstandard frame, whose bytes are counted and hashed as they are read.
pub struct ZstdFrame<R: Read> {
    inner: StreamingDecoder<R, ruzstd::decoding::FrameDecoder>,
    hash: Xxh64,
    /// The length its header declares.
    declared: Option<u64>,
}

impl<R: Read> ZstdFrame<R> {
    pub fn new(source: R, window: u64, declared: Option<u64>) -> Result<Self, FrameDecoderError> {
        Ok(Self {
            inner: StreamingDecoder::new_with_max_window_size(source, window)?,
            hash: Xxh64::new(),
            declared,
        })
    }
}

impl<R: Read> Read for ZstdFrame<R> {
    fn read(&mut self, buf: &mut [u8]) -> io::Result<usize> {
        if buf.is_empty() {
            return Ok(0);
        }
        // The decoder wraps the end of its input in its own errors, all of one kind: said here as what it is.
        let n = self.inner.read(buf).map_err(|e| {
            io::Error::new(
                if cut(&e) {
                    io::ErrorKind::UnexpectedEof
                } else {
                    io::ErrorKind::InvalidData
                },
                e,
            )
        })?;
        self.hash.write(&buf[..n]);
        if n == 0 {
            let said = self.inner.decoder.get_checksum_from_data();
            // The frame keeps the hash's lower half.
            if said.is_some_and(|c| c != self.hash.finish() as u32)
                || self.declared.is_some_and(|d| d != self.hash.total)
            {
                return Err(io::Error::new(
                    io::ErrorKind::InvalidData,
                    "the frame does not match its checksum or its length",
                ));
            }
        }
        Ok(n)
    }
}

/// Whether an error comes from the input ending, however many of the decoder's own errors it is wrapped in.
fn cut(e: &io::Error) -> bool {
    let mut at = e.get_ref().map(|e| e as &(dyn std::error::Error + 'static));
    while let Some(e) = at {
        if let Some(io) = e.downcast_ref::<io::Error>() {
            return io.kind() == io::ErrorKind::UnexpectedEof;
        }
        at = e.source();
    }
    false
}

/// XXH64 with seed 0, the hash a Zstandard frame is checked by (RFC 8878, 3.1.1).
struct Xxh64 {
    acc: [u64; 4],
    held: [u8; 32],
    /// How much of `held` is filled.
    holds: usize,
    total: u64,
}

const P1: u64 = 0x9E37_79B1_85EB_CA87;
const P2: u64 = 0xC2B2_AE3D_27D4_EB4F;
const P3: u64 = 0x1656_67B1_9E37_79F9;
const P4: u64 = 0x85EB_CA77_C2B2_AE63;
const P5: u64 = 0x27D4_EB2F_1656_67C5;

fn round(acc: u64, lane: u64) -> u64 {
    acc.wrapping_add(lane.wrapping_mul(P2))
        .rotate_left(31)
        .wrapping_mul(P1)
}

fn stripe(acc: &mut [u64; 4], block: &[u8; 32]) {
    for (a, lane) in acc.iter_mut().zip(block.as_chunks::<8>().0) {
        *a = round(*a, u64::from_le_bytes(*lane));
    }
}

impl Xxh64 {
    fn new() -> Self {
        Self {
            acc: [P1.wrapping_add(P2), P2, 0, 0u64.wrapping_sub(P1)],
            held: [0; 32],
            holds: 0,
            total: 0,
        }
    }

    fn write(&mut self, mut bytes: &[u8]) {
        self.total = self.total.wrapping_add(bytes.len() as u64);
        if self.holds > 0 {
            let take = (32 - self.holds).min(bytes.len());
            self.held[self.holds..self.holds + take].copy_from_slice(&bytes[..take]);
            self.holds += take;
            bytes = &bytes[take..];
            if self.holds < 32 {
                return;
            }
            stripe(&mut self.acc, &self.held);
        }
        let (blocks, rest) = bytes.as_chunks::<32>();
        for b in blocks {
            stripe(&mut self.acc, b);
        }
        self.held[..rest.len()].copy_from_slice(rest);
        self.holds = rest.len();
    }

    fn finish(&self) -> u64 {
        let [a, b, c, d] = self.acc;
        let mut h = if self.total >= 32 {
            let mixed = a
                .rotate_left(1)
                .wrapping_add(b.rotate_left(7))
                .wrapping_add(c.rotate_left(12))
                .wrapping_add(d.rotate_left(18));
            self.acc.iter().fold(mixed, |h, &v| {
                (h ^ round(0, v)).wrapping_mul(P1).wrapping_add(P4)
            })
        } else {
            P5
        };
        h = h.wrapping_add(self.total);
        let (eights, rest) = self.held[..self.holds].as_chunks::<8>();
        for e in eights {
            h = (h ^ round(0, u64::from_le_bytes(*e)))
                .rotate_left(27)
                .wrapping_mul(P1)
                .wrapping_add(P4);
        }
        let (fours, rest) = rest.as_chunks::<4>();
        for f in fours {
            h = (h ^ u64::from(u32::from_le_bytes(*f)).wrapping_mul(P1))
                .rotate_left(23)
                .wrapping_mul(P2)
                .wrapping_add(P3);
        }
        for &b in rest {
            h = (h ^ u64::from(b).wrapping_mul(P5))
                .rotate_left(11)
                .wrapping_mul(P1);
        }
        h = (h ^ (h >> 33)).wrapping_mul(P2);
        h = (h ^ (h >> 29)).wrapping_mul(P3);
        h ^ (h >> 32)
    }
}

/// The hash of `bytes`, for a test that writes a frame.
#[cfg(test)]
pub fn xxh64(bytes: &[u8]) -> u64 {
    let mut h = Xxh64::new();
    h.write(bytes);
    h.finish()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn xxh64_gives_the_published_values_however_the_bytes_arrive() {
        let of = |b: &[u8], step: usize| {
            let mut h = Xxh64::new();
            b.chunks(step).for_each(|c| h.write(c));
            h.finish()
        };
        let long = b"Nobody inspects the spammish repetition";
        for step in [1, 7, 32, 64] {
            assert_eq!(of(b"", step), 0xEF46_DB37_51D8_E999);
            assert_eq!(of(b"a", step), 0xD24E_C4F1_A98C_6E5B);
            assert_eq!(of(b"abc", step), 0x44BC_2CF5_AD77_0999);
            assert_eq!(of(long, step), 0xFBCE_A83C_8A37_8BF1);
        }
    }

    #[test]
    fn a_gzip_of_many_members_reads_on_and_stops_at_what_is_no_member() {
        let one = crate::archive::testkit::gzip(b"one ");
        let two = crate::archive::testkit::gzip(b"two");
        for (tail, whole) in [
            (&b""[..], true),
            (&b"\n"[..], true),
            (&[0u8; 512][..], true),
            // The start of a member that is not all there.
            (&[0x1f, 0x8b, 8][..], false),
        ] {
            let bytes = [&one[..], &two[..], tail].concat();
            let mut out = Vec::new();
            let read = GzMembers::new(&bytes[..]).read_to_end(&mut out);
            assert_eq!(out, b"one two", "{tail:?}");
            assert_eq!(read.is_ok(), whole, "{tail:?}");
        }
    }
}
