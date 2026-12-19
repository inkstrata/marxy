//! Spike, Windows part: each of the fourteen questions of the file-verbs report, section 8, answered by a call.
//! `cargo run -- <q1|q2|...|all>`; every line printed is `Qn | what | result` and goes to results.txt too.
#![allow(clippy::all)]
use std::fs::{self, File, OpenOptions};
use std::io::{self, Write};
use std::os::windows::ffi::OsStrExt;
use std::os::windows::fs::{symlink_dir, symlink_file, OpenOptionsExt};
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::{Arc, Mutex};
use windows::core::{implement, Interface, GUID, HRESULT, PCSTR, PCWSTR};
use windows::Win32::Foundation::*;
use windows::Win32::Storage::FileSystem::*;
use windows::Win32::System::Com::*;
use windows::Win32::UI::Shell::Common::*;
use windows::Win32::UI::Shell::*;
use windows::Win32::UI::WindowsAndMessaging::*;

static LOG: Mutex<Option<File>> = Mutex::new(None);
/// Nothing personal in the record: the profile folder becomes `<user>` and every SID `<sid>`.
fn redact(s: &str) -> String {
    let mut s = s.to_string();
    if let Ok(h) = std::env::var("USERPROFILE") {
        let user = h.rsplit('\\').next().unwrap_or("").to_string();
        let lower = s.to_lowercase();
        let hl = h.to_lowercase();
        if let Some(i) = lower.find(&hl) { s.replace_range(i..i + h.len(), "C:\\Users\\<user>"); let _ = user; }
        while let Some(i) = s.to_lowercase().find(&hl) { s.replace_range(i..i + h.len(), "C:\\Users\\<user>"); }
    }
    while let Some(i) = s.find("S-1-5-21-") {
        let end = s[i..].find(|c: char| !(c.is_ascii_digit() || c == '-' || c == 'S')).map(|n| i + n).unwrap_or(s.len());
        s.replace_range(i..end, "<sid>");
    }
    s
}
fn out(q: &str, what: &str, res: impl AsRef<str>) {
    let line = redact(&format!("{q} | {what} | {}", res.as_ref().replace('\n', " ")));
    println!("{line}");
    if let Some(f) = LOG.lock().unwrap().as_mut() {
        let _ = writeln!(f, "{line}");
    }
}
fn io_s<T>(r: io::Result<T>) -> String {
    match r {
        Ok(_) => "ok".into(),
        Err(e) => format!("ERR os error {} ({})", e.raw_os_error().unwrap_or(-1), e.to_string().trim()),
    }
}
fn hr_s<T>(r: &windows::core::Result<T>) -> String {
    match r {
        Ok(_) => "ok".into(),
        Err(e) => format!("ERR HRESULT 0x{:08X} ({})", e.code().0 as u32, e.message().trim()),
    }
}
fn w(s: impl AsRef<std::ffi::OsStr>) -> Vec<u16> {
    s.as_ref().encode_wide().chain(Some(0)).collect()
}
fn scratch_root() -> PathBuf { std::env::current_dir().unwrap().join("scratch") }
fn root() -> PathBuf {
    let p = std::env::current_dir().unwrap().join("scratch");
    fs::create_dir_all(&p).unwrap();
    p
}
fn fresh(tag: &str) -> PathBuf {
    let d = root().join(format!("{tag}-{}", std::process::id()));
    let _ = fs::remove_dir_all(&d);
    fs::create_dir_all(&d).unwrap();
    d
}
fn mk(p: &Path, s: &str) {
    fs::write(p, s).unwrap();
}
fn attrs(p: &Path) -> String {
    let a = unsafe { GetFileAttributesW(PCWSTR(w(p).as_ptr())) };
    if a == u32::MAX { "none".into() } else { format!("0x{a:X}") }
}
fn names(d: &Path) -> String {
    let mut v: Vec<String> = fs::read_dir(d).map(|r| r.filter_map(|e| e.ok()).map(|e| e.file_name().to_string_lossy().into_owned()).collect()).unwrap_or_default();
    v.sort();
    format!("[{}]", v.join(", "))
}
/// The admin share of the path's own drive, reached as a network path: `D:\x` becomes `\\localhost\D$\x`.
fn unc_of(d: &Path) -> PathBuf {
    let s = d.to_string_lossy();
    let (drive, rest) = s.split_at(2);
    PathBuf::from(format!("\\\\localhost\\{}${}", &drive[..1], rest))
}

// ---- the shell's recycle call -------------------------------------------------------------------------------------
#[implement(IFileOperationProgressSink)]
struct Sink(Arc<Mutex<Vec<String>>>);
#[allow(non_snake_case)]
impl IFileOperationProgressSink_Impl for Sink_Impl {
    fn StartOperations(&self) -> windows::core::Result<()> { Ok(()) }
    fn FinishOperations(&self, hr: HRESULT) -> windows::core::Result<()> {
        self.0.lock().unwrap().push(format!("Finish hr=0x{:08X}", hr.0 as u32)); Ok(())
    }
    fn PreRenameItem(&self, _: u32, _: windows::core::Ref<IShellItem>, _: &PCWSTR) -> windows::core::Result<()> { Ok(()) }
    fn PostRenameItem(&self, _: u32, _: windows::core::Ref<IShellItem>, _: &PCWSTR, _: HRESULT, _: windows::core::Ref<IShellItem>) -> windows::core::Result<()> { Ok(()) }
    fn PreMoveItem(&self, _: u32, _: windows::core::Ref<IShellItem>, _: windows::core::Ref<IShellItem>, _: &PCWSTR) -> windows::core::Result<()> { Ok(()) }
    fn PostMoveItem(&self, _: u32, _: windows::core::Ref<IShellItem>, _: windows::core::Ref<IShellItem>, _: &PCWSTR, _: HRESULT, _: windows::core::Ref<IShellItem>) -> windows::core::Result<()> { Ok(()) }
    fn PreCopyItem(&self, _: u32, _: windows::core::Ref<IShellItem>, _: windows::core::Ref<IShellItem>, _: &PCWSTR) -> windows::core::Result<()> { Ok(()) }
    fn PostCopyItem(&self, _: u32, _: windows::core::Ref<IShellItem>, _: windows::core::Ref<IShellItem>, _: &PCWSTR, _: HRESULT, _: windows::core::Ref<IShellItem>) -> windows::core::Result<()> { Ok(()) }
    fn PreDeleteItem(&self, f: u32, _: windows::core::Ref<IShellItem>) -> windows::core::Result<()> {
        self.0.lock().unwrap().push(format!("PreDelete flags=0x{f:X}")); Ok(())
    }
    fn PostDeleteItem(&self, f: u32, _: windows::core::Ref<IShellItem>, hr: HRESULT, newly: windows::core::Ref<IShellItem>) -> windows::core::Result<()> {
        let n = newly.as_ref().map(|i| item_path(i)).unwrap_or_else(|| "(no new item)".into());
        self.0.lock().unwrap().push(format!("PostDelete flags=0x{f:X} hr=0x{:08X} new={n}", hr.0 as u32)); Ok(())
    }
    fn PreNewItem(&self, _: u32, _: windows::core::Ref<IShellItem>, _: &PCWSTR) -> windows::core::Result<()> { Ok(()) }
    fn PostNewItem(&self, _: u32, _: windows::core::Ref<IShellItem>, _: &PCWSTR, _: &PCWSTR, _: u32, _: HRESULT, _: windows::core::Ref<IShellItem>) -> windows::core::Result<()> { Ok(()) }
    fn UpdateProgress(&self, _: u32, _: u32) -> windows::core::Result<()> { Ok(()) }
    fn ResetTimer(&self) -> windows::core::Result<()> { Ok(()) }
    fn PauseTimer(&self) -> windows::core::Result<()> { Ok(()) }
    fn ResumeTimer(&self) -> windows::core::Result<()> { Ok(()) }
}
fn item_name(i: &IShellItem, kind: SIGDN) -> String {
    unsafe {
        match i.GetDisplayName(kind) {
            Ok(p) => { let s = p.to_string().unwrap_or_default(); CoTaskMemFree(Some(p.0 as _)); s }
            Err(e) => format!("(err 0x{:08X})", e.code().0 as u32),
        }
    }
}
fn item_path(i: &IShellItem) -> String { format!("{} / {}", item_name(i, SIGDN_FILESYSPATH), item_name(i, SIGDN_NORMALDISPLAY)) }

const NO_UI: u32 = 0x4 | 0x10 | 0x400 | 0x200; // FOF_SILENT | FOF_NOCONFIRMATION | FOF_NOERRORUI | FOF_NOCONFIRMMKDIR
const RECYCLE: u32 = 0x80000; // FOFX_RECYCLEONDELETE
const UNDO_REC: u32 = 0x20000000; // FOFX_ADDUNDORECORD

fn recycle(path: &Path, flags: u32) -> (String, Vec<String>) {
    unsafe {
        let log = Arc::new(Mutex::new(vec![]));
        let r: windows::core::Result<()> = (|| {
            let op: IFileOperation = CoCreateInstance(&FileOperation, None, CLSCTX_ALL)?;
            op.SetOperationFlags(FILEOPERATION_FLAGS(flags))?;
            let item: IShellItem = SHCreateItemFromParsingName(PCWSTR(w(path).as_ptr()), None)?;
            let sink: IFileOperationProgressSink = Sink(log.clone()).into();
            op.DeleteItem(&item, &sink)?;
            op.PerformOperations()?;
            let aborted = op.GetAnyOperationsAborted()?;
            log.lock().unwrap().push(format!("AnyOperationsAborted={}", aborted.as_bool()));
            Ok(())
        })();
        let v = log.lock().unwrap().clone();
        (hr_s(&r), v)
    }
}
/// ITransferSource::RecycleItem, the call that recycles or fails (what the `trash` crate uses on Windows).
fn recycle_ts(path: &Path) -> String {
    unsafe {
        let r: windows::core::Result<IShellItem> = (|| {
            let bin: IShellItem = SHGetKnownFolderItem(&FOLDERID_RecycleBinFolder, KF_FLAG_DEFAULT, None)?;
            let item: IShellItem = SHCreateItemFromParsingName(PCWSTR(w(path).as_ptr()), None)?;
            let folder = item.GetParent()?;
            let src: ITransferSource = folder.BindToHandler(None, &BHID_Transfer)?;
            src.RecycleItem(&item, &bin, TSF_NORMAL.0 as u32)
        })();
        match &r { Ok(i) => format!("ok, recycled item answered: {}", item_path(i)), Err(_) => hr_s(&r) }
    }
}
fn report_ts(q: &str, what: &str, path: &Path) {
    let r = recycle_ts(path);
    out(q, &format!("{what} [RecycleItem]"), format!("call={r}; exists_after={}", fs::symlink_metadata(path).is_ok()));
}
fn report_recycle(q: &str, what: &str, path: &Path, flags: u32) {
    let (r, log) = recycle(path, flags);
    out(q, what, format!("call={r}; sink=[{}]; exists_after={}", log.join(" ; "), fs::symlink_metadata(path).is_ok()));
}

// ---- the bin ------------------------------------------------------------------------------------------------------
const DISPLACED_FROM: PROPERTYKEY = PROPERTYKEY { fmtid: GUID::from_u128(0x9b174b33_40ff_11d2_a27e_00c04fc30871), pid: 2 };
fn bin_items() -> Vec<(String, String, String, IShellItem)> {
    let mut v = vec![];
    unsafe {
        let bin: IShellItem = match SHGetKnownFolderItem(&FOLDERID_RecycleBinFolder, KF_FLAG_DEFAULT, None) { Ok(b) => b, Err(_) => return v };
        let en: IEnumShellItems = match bin.BindToHandler(None, &BHID_EnumItems) { Ok(e) => e, Err(_) => return v };
        loop {
            let mut a: [Option<IShellItem>; 1] = [None];
            let mut got = 0u32;
            if en.Next(&mut a, Some(&mut got)).is_err() || got == 0 { break; }
            let Some(it) = a[0].take() else { break };
            let it2: Result<IShellItem2, _> = it.cast();
            let from = it2.and_then(|i| i.GetString(&DISPLACED_FROM).map(|p| { let s = p.to_string().unwrap_or_default(); CoTaskMemFree(Some(p.0 as _)); s })).unwrap_or_default();
            v.push((item_name(&it, SIGDN_NORMALDISPLAY), from, item_name(&it, SIGDN_FILESYSPATH), it));
        }
    }
    v
}
fn bin_find(stem: &str) -> Option<(String, String, String, IShellItem)> {
    // only ever an item that came from this spike's own scratch folder, so a purge cannot touch anything else in the bin
    let own = scratch_root().to_string_lossy().to_lowercase();
    bin_items().into_iter().find(|(n, f, ..)| f.to_lowercase().starts_with(&own) && (n.contains(stem) || f.contains(stem)))
}
/// Any bin item whose name carries the stem, wherever it came from (to prove a share's item is in no bin).
fn bin_find_any(stem: &str) -> bool { bin_items().iter().any(|(n, f, ..)| n.contains(stem) || f.contains(stem)) }
fn bin_restore(it: &IShellItem) -> String {
    unsafe {
        let r: windows::core::Result<()> = (|| {
            let cm: IContextMenu = it.BindToHandler(None, &BHID_SFUIObject)?;
            let menu = CreatePopupMenu()?;
            cm.QueryContextMenu(menu, 0, 1, 0x7fff, CMF_NORMAL).ok()?;
            let info = CMINVOKECOMMANDINFO {
                cbSize: std::mem::size_of::<CMINVOKECOMMANDINFO>() as u32,
                fMask: 0x400, // CMIC_MASK_FLAG_NO_UI
                lpVerb: PCSTR(b"undelete\0".as_ptr()),
                nShow: SW_HIDE.0,
                ..Default::default()
            };
            cm.InvokeCommand(&info)?;
            Ok(())
        })();
        hr_s(&r)
    }
}
/// Permanently remove one of the spike's own items from the bin.
fn bin_purge(it: &IShellItem) -> String {
    unsafe {
        let r: windows::core::Result<()> = (|| {
            let op: IFileOperation = CoCreateInstance(&FileOperation, None, CLSCTX_ALL)?;
            op.SetOperationFlags(FILEOPERATION_FLAGS(NO_UI))?;
            op.DeleteItem(it, None)?;
            op.PerformOperations()
        })();
        hr_s(&r)
    }
}
fn purge_stem(stem: &str) {
    for _ in 0..10 {
        let Some((.., it)) = bin_find(stem) else { return };
        bin_purge(&it);
    }
}

// ---- Q1 -----------------------------------------------------------------------------------------------------------
fn q1() {
    let q = "Q1";
    unsafe {
        for root in ["C:\\", "D:\\", "G:\\", "\\\\localhost\\D$\\", "\\\\localhost\\IPC$\\"] {
            let mut info = SHQUERYRBINFO { cbSize: std::mem::size_of::<SHQUERYRBINFO>() as u32, ..Default::default() };
            let r = SHQueryRecycleBinW(PCWSTR(w(root).as_ptr()), &mut info);
            out(q, &format!("SHQueryRecycleBinW({root})"), format!("{}; items={} bytes={}", hr_s(&r), info.i64NumItems, info.i64Size));
        }
        for root in ["C:\\", "D:\\", "\\\\localhost\\D$\\"] {
            let t = GetDriveTypeW(PCWSTR(w(root).as_ptr()));
            out(q, &format!("GetDriveTypeW({root})"), format!("{t} (3=fixed 4=remote 2=removable)"));
        }
    }
    let d = fresh("q1");
    let f = d.join("local-q1.txt"); mk(&f, "x");
    report_recycle(q, "IFileOperation recycle, local NTFS, FOF_NO_UI|RECYCLEONDELETE", &f, NO_UI | RECYCLE);
    purge_stem("local-q1");
    mk(&f, "x");
    report_ts(q, "recycle, local NTFS", &f);
    purge_stem("local-q1");
    let ud = unc_of(&d);
    out(q, "share path used", ud.display().to_string());
    let sf = ud.join("share-q1.txt");
    out(q, "write through the share", io_s(fs::write(&sf, "x")));
    if sf.exists() {
        report_recycle(q, "IFileOperation recycle on the share, FOF_NO_UI|RECYCLEONDELETE", &sf, NO_UI | RECYCLE);
        out(q, "   is share-q1 in any bin afterwards?", format!("{} (any origin, so a share path counts)", bin_find_any("share-q1")));
        purge_stem("share-q1");
        mk(&sf, "x");
        report_ts(q, "recycle on the share", &sf);
        let sf2 = ud.join("share2-q1.txt"); mk(&sf2, "x");
        unsafe {
            let mut p = w(&sf2); p.push(0);
            let mut op = SHFILEOPSTRUCTW { wFunc: FO_DELETE, pFrom: PCWSTR(p.as_ptr()), fFlags: (FOF_ALLOWUNDO.0 | FOF_NOCONFIRMATION.0 | FOF_NOERRORUI.0 | FOF_SILENT.0) as u16, ..Default::default() };
            let rc = SHFileOperationW(&mut op);
            out(q, "SHFileOperationW(FO_DELETE, ALLOWUNDO|NOCONFIRMATION|SILENT) on the share", format!("rc=0x{rc:X} aborted={} exists_after={}", op.fAnyOperationsAborted.as_bool(), sf2.exists()));
        }
        let sf3 = ud.join("share3-q1.txt"); mk(&sf3, "x");
        report_recycle(q, "IFileOperation DeleteItem on the share with NO recycle flag", &sf3, NO_UI);
    }
    let big = d.join("big-q1.bin");
    {
        let f = File::create(&big).unwrap();
        let _ = Command::new("fsutil").args(["sparse", "setflag"]).arg(&big).output();
        out(q, "sparse 400 GB file on D: (bin cap on D: ASSUMED about 100 GB, 5 percent of the disk; not read from the registry)", io_s(f.set_len(400u64 << 30)));
    }
    report_recycle(q, "IFileOperation recycle of the 400 GB item, FOF_NO_UI|RECYCLEONDELETE", &big, NO_UI | RECYCLE);
    { let f = File::create(&big).unwrap(); let _ = Command::new("fsutil").args(["sparse", "setflag"]).arg(&big).output(); let _ = f.set_len(400u64 << 30); }
    report_ts(q, "recycle of the 400 GB item", &big);
    out(q, "   in the bin afterwards (RecycleItem)?", format!("{}", bin_find_any("big-q1")));
    purge_stem("big-q1");
    out(q, "   is big-q1 in the bin afterwards? (IFileOperation case earlier)", format!("{}", bin_find_any("big-q1")));
    purge_stem("big-q1");
    let _ = fs::remove_file(&big);
    let _ = fs::remove_dir_all(&d);
}

// ---- Q2 / Q3 ------------------------------------------------------------------------------------------------------
fn q2() {
    let q = "Q2";
    let d = fresh("q2");
    let f = d.join("restoreme-q2.txt");
    mk(&f, "content-A");
    report_ts(q, "recycle", &f);
    match bin_find("restoreme-q2") {
        None => out(q, "item found in the bin by enumeration", "NOT FOUND"),
        Some((name, from, fs_path, it)) => {
            out(q, "bin enumeration of the item", format!("display={name}; displaced_from={from}; fs_path={fs_path}"));
            out(q, "undelete verb (IContextMenu::InvokeCommand \"undelete\", CMIC_MASK_FLAG_NO_UI)", bin_restore(&it));
            out(q, "restored", format!("exists={} content={:?}", f.exists(), fs::read_to_string(&f).ok()));
        }
    }
    purge_stem("restoreme-q2");
    out(q, "bin cleaned of the spike's own items", format!("left={}", bin_find("restoreme-q2").is_some()));
    let fd = d.join("folder-q2"); fs::create_dir(&fd).unwrap(); mk(&fd.join("in.txt"), "i");
    report_ts(q, "recycle a folder with one file", &fd);
    if let Some((n, from, _, it)) = bin_find("folder-q2") {
        out(q, "folder in the bin", format!("display={n} from={from}; restore={}", bin_restore(&it)));
        out(q, "folder restored", format!("exists={} inner={}", fd.exists(), fd.join("in.txt").exists()));
    }
    purge_stem("folder-q2");
    let _ = fs::remove_dir_all(&d);
}
/// The taken name: run alone, since the shell opens a modal "Replace or Skip Files" window and the call blocks.
fn q2x() {
    let q = "Q2";
    let d = fresh("q2x");
    let f = d.join("taken-q2x.txt");
    mk(&f, "content-A");
    let _ = recycle(&f, NO_UI | RECYCLE);
    mk(&f, "content-B-newcomer");
    if let Some((.., it)) = bin_find("taken-q2x") {
        out(q, "about to undelete onto a taken name (NO_UI flag set)", "the call is expected to block; a watcher reads this process's window title after 6 s"); let _ = io::stdout().flush();
        let pid = std::process::id();
        let f2 = f.clone();
        std::thread::spawn(move || {
            std::thread::sleep(std::time::Duration::from_secs(6));
            let t = Command::new("powershell").args(["-NoProfile", "-Command", &format!("(Get-Process -Id {pid}).MainWindowTitle")]).output().map(|o| String::from_utf8_lossy(&o.stdout).trim().to_string()).unwrap_or_default();
            out("Q2", "undelete onto a taken name: still blocked after 6 s; this process's window title", format!("{t:?}; the name still holds the newcomer: {:?}", fs::read_to_string(&f2).ok()));
            std::process::exit(0);
        });
        out(q, "undelete while the name is taken (NO_UI)", bin_restore(&it));
        out(q, "after the undelete onto a taken name", format!("dir={}; content_at_name={:?}", names(&d), fs::read_to_string(&f).ok()));
    }
}
fn purge() { for s in std::env::args().skip(2) { purge_stem(&s); } out("--", "purged stems", format!("{:?}", std::env::args().skip(2).collect::<Vec<_>>())); }
fn q3() {
    out("Q3", "Explorer's own Ctrl+Z", "NOT ANSWERABLE from a program: needs a person pressing Ctrl+Z in an Explorer window. Every recycle here went through RecycleItem with TSF_NORMAL, or IFileOperation without the undo-record flag; no call with FOFX_ADDUNDORECORD was made. The undo stack lives inside explorer.exe and has no query API. Left for a session with a screen.");
}

// ---- Q6 / Q7: the rename that refuses, case -----------------------------------------------------------------------
fn move_noreplace(a: &Path, b: &Path) -> String {
    unsafe { match MoveFileExW(PCWSTR(w(a).as_ptr()), PCWSTR(w(b).as_ptr()), MOVE_FILE_FLAGS(0)) { Ok(_) => "ok".into(), Err(e) => format!("ERR HRESULT 0x{:08X} ({})", e.code().0 as u32, e.message().trim()) } }
}
/// FileRenameInfoEx on a handle: flags 0 = refuse if the target exists.
fn rename_by_handle(a: &Path, b: &Path, flags: u32) -> String {
    #[repr(C)]
    struct RenameEx { flags: u32, root: HANDLE, len: u32, name: [u16; 600] }
    unsafe {
        let h = CreateFileW(PCWSTR(w(a).as_ptr()), 0x00010000 | 0x80, FILE_SHARE_MODE(7), None, OPEN_EXISTING, FILE_FLAG_BACKUP_SEMANTICS, None);
        let h = match h { Ok(h) => h, Err(e) => return format!("open ERR 0x{:08X}", e.code().0 as u32) };
        let mut info = RenameEx { flags, root: HANDLE::default(), len: 0, name: [0; 600] };
        let n: Vec<u16> = b.as_os_str().encode_wide().collect();
        info.name[..n.len()].copy_from_slice(&n);
        info.len = (n.len() * 2) as u32;
        let r = SetFileInformationByHandle(h, FileRenameInfoEx, &info as *const _ as *const _, std::mem::size_of::<RenameEx>() as u32);
        let s = match r { Ok(_) => "ok".into(), Err(e) => format!("ERR HRESULT 0x{:08X} ({})", e.code().0 as u32, e.message().trim()) };
        let _ = CloseHandle(h);
        s
    }
}
fn q6() {
    let q = "Q6";
    let d = fresh("q6");
    let (a, b) = (d.join("a.txt"), d.join("b.txt"));
    mk(&a, "A"); mk(&b, "B");
    out(q, "fs::rename file onto existing file (what std does)", format!("{}; b now holds {:?}", io_s(fs::rename(&a, &b)), fs::read_to_string(&b).ok()));
    mk(&a, "A"); mk(&b, "B");
    out(q, "MoveFileExW without REPLACE_EXISTING onto existing file", format!("{}; b {:?} a_exists={}", move_noreplace(&a, &b), fs::read_to_string(&b).ok(), a.exists()));
    out(q, "FileRenameInfoEx flags=0 (no replace) by handle, onto existing file", format!("{}; b {:?} a_exists={}", rename_by_handle(&a, &b, 0), fs::read_to_string(&b).ok(), a.exists()));
    out(q, "FileRenameInfoEx flags=REPLACE_IF_EXISTS|POSIX_SEMANTICS (3) by handle", format!("{}; b {:?} a_exists={}", rename_by_handle(&a, &b, 3), fs::read_to_string(&b).ok(), a.exists()));
    mk(&a, "A"); let _ = fs::remove_file(&b);
    out(q, "FileRenameInfoEx flags=0 to a free name", format!("{}; dir={}", rename_by_handle(&a, &d.join("free.txt"), 0), names(&d)));
    let (da, db) = (d.join("da"), d.join("db")); fs::create_dir(&da).unwrap(); fs::create_dir(&db).unwrap();
    out(q, "MoveFileExW dir onto existing empty dir (no replace flag)", move_noreplace(&da, &db));
    out(q, "fs::rename dir onto existing EMPTY dir", format!("{}; dir={}", io_s(fs::rename(&da, &db)), names(&d)));
    let (dc, dd) = (d.join("dc"), d.join("dd")); fs::create_dir(&dc).unwrap(); fs::create_dir(&dd).unwrap(); mk(&dd.join("keep.txt"), "k");
    out(q, "fs::rename dir onto existing NON-empty dir", format!("{}; dd={}", io_s(fs::rename(&dc, &dd)), names(&dd)));
    out(q, "FileRenameInfoEx flags=0 dir onto existing non-empty dir", rename_by_handle(&dc, &dd, 0));
    out(q, "other filesystems", "C:, D:, G: all NTFS; no exFAT, FAT32, ReFS or removable disk here; a VHD needs admin. exFAT/FAT32 parts NOT RUN.");
    let ud = unc_of(&d);
    let (sa, sb) = (ud.join("sa.txt"), ud.join("sb.txt")); mk(&sa, "A"); mk(&sb, "B");
    out(q, "MoveFileExW no-replace on a UNC path (SMB loopback to this NTFS disk)", format!("{}; sb {:?}", move_noreplace(&sa, &sb), fs::read_to_string(&sb).ok()));
    out(q, "FileRenameInfoEx flags=0 on a UNC path", rename_by_handle(&sa, &sb, 0));
    let _ = fs::remove_dir_all(&d);
}
fn q7() {
    let q = "Q7";
    let d = fresh("q7");
    let a = d.join("Readme.txt"); mk(&a, "R");
    let b = d.join("README.TXT");
    out(q, "MoveFileExW (no replace) Readme.txt -> README.TXT, a change of case only", format!("{}; dir={}", move_noreplace(&a, &b), names(&d)));
    let c = d.join("readme.txt");
    out(q, "FileRenameInfoEx flags=0, README.TXT -> readme.txt", format!("{}; dir={}", rename_by_handle(&b, &c, 0), names(&d)));
    out(q, "fs::rename, readme.txt -> Readme.txt", format!("{}; dir={}", io_s(fs::rename(&c, &a)), names(&d)));
    mk(&d.join("Other.txt"), "O");
    out(q, "no-replace rename Readme.txt -> OTHER.TXT (a different file, same name when folded)", format!("{}; dir={}", move_noreplace(&a, &d.join("OTHER.TXT")), names(&d)));
    out(q, "Path::exists on another spelling", format!("probing README.TXT while Readme.txt exists -> {}", d.join("README.TXT").exists()));
    let cs = d.join("cs"); fs::create_dir(&cs).unwrap();
    let r = Command::new("fsutil").args(["file", "setCaseSensitiveInfo"]).arg(&cs).arg("enable").output().unwrap();
    out(q, "fsutil file setCaseSensitiveInfo enable", format!("exit={:?} {}{}", r.status.code(), String::from_utf8_lossy(&r.stdout).trim(), String::from_utf8_lossy(&r.stderr).trim()));
    mk(&cs.join("x.txt"), "1");
    let r2 = fs::write(cs.join("X.txt"), "2");
    out(q, "two names differing only in case in that folder", format!("write X.txt: {}; dir={}", io_s(r2), names(&cs)));
    let _ = Command::new("fsutil").args(["file", "setCaseSensitiveInfo"]).arg(&cs).arg("disable").output();
    let nfc = d.join("caf\u{e9}.txt"); let nfd = d.join("cafe\u{301}.txt");
    mk(&nfc, "nfc");
    out(q, "NFC (e-acute) vs NFD (e + combining acute), both written", format!("{}; dir={}", io_s(fs::write(&nfd, "nfd")), names(&d)));
    let _ = fs::remove_dir_all(&d);
}

// ---- Q8: links -----------------------------------------------------------------------------------------------------
fn q8() {
    let q = "Q8";
    let d = fresh("q8");
    let tf = d.join("target.txt"); mk(&tf, "T");
    let td = d.join("targetdir"); fs::create_dir(&td).unwrap(); mk(&td.join("inner.txt"), "I");
    let r = symlink_file(&tf, d.join("lnk-file"));
    out(q, "create file symlink (unprivileged)", io_s(r));
    if d.join("lnk-file").symlink_metadata().is_ok() {
        let _ = symlink_dir(&td, d.join("lnk-dir"));
        let _ = symlink_file(d.join("nowhere.txt"), d.join("lnk-dangling"));
    }
    let mkj = || { Command::new("cmd").args(["/c", "mklink", "/J"]).arg(d.join("junc")).arg(&td).output().unwrap() };
    let j = mkj();
    out(q, "mklink /J junction", String::from_utf8_lossy(&j.stdout).trim().to_string());
    let list = ["lnk-file", "lnk-dir", "lnk-dangling", "junc"];
    for n in list {
        let p = d.join(n);
        out(q, "metadata without following", match fs::symlink_metadata(&p) { Ok(m) => format!("{n}: attrs={} symlink={} is_dir={}", attrs(&p), m.file_type().is_symlink(), m.is_dir()), Err(e) => format!("{n}: {}", io_s::<()>(Err(e))) });
    }
    for n in list {
        let p = d.join(n);
        if fs::symlink_metadata(&p).is_err() { continue; }
        let np = d.join(format!("{n}-renamed"));
        out(q, &format!("rename {n} (fs::rename)"), format!("{}; target intact={} inner intact={}", io_s(fs::rename(&p, &np)), tf.exists(), td.join("inner.txt").exists()));
        let _ = fs::rename(&np, &p);
    }
    for n in list {
        let p = d.join(n);
        if fs::symlink_metadata(&p).is_err() { continue; }
        report_ts(q, &format!("recycle {n}"), &p);
        out(q, &format!("   after recycling {n}"), format!("target intact={} inner intact={} in_bin={}", tf.exists(), td.join("inner.txt").exists(), bin_find(n).is_some()));
        purge_stem(n);
    }
    if !tf.exists() { mk(&tf, "T"); }
    if !td.join("inner.txt").exists() { fs::create_dir_all(&td).unwrap(); mk(&td.join("inner.txt"), "I"); }
    let _ = symlink_file(&tf, d.join("lnk-file")); let _ = symlink_dir(&td, d.join("lnk-dir")); let _ = symlink_file(d.join("nowhere.txt"), d.join("lnk-dangling"));
    let _ = mkj();
    out(q, "fs::remove_file on file symlink", format!("{}; target intact={}", io_s(fs::remove_file(d.join("lnk-file"))), tf.exists()));
    out(q, "fs::remove_file on dangling symlink", io_s(fs::remove_file(d.join("lnk-dangling"))));
    out(q, "fs::remove_file on directory symlink", format!("{}; inner intact={}", io_s(fs::remove_file(d.join("lnk-dir"))), td.join("inner.txt").exists()));
    out(q, "fs::remove_dir on directory symlink", format!("{}; inner intact={}", io_s(fs::remove_dir(d.join("lnk-dir"))), td.join("inner.txt").exists()));
    { let _ = mkj(); let _ = fs::remove_dir_all(d.join("junc")); let _ = mkj(); }
    out(q, "fs::remove_dir on junction", format!("{}; inner intact={}", io_s(fs::remove_dir(d.join("junc"))), td.join("inner.txt").exists()));
    let _ = mkj();
    out(q, "fs::remove_file on junction", format!("{}; inner intact={}", io_s(fs::remove_file(d.join("junc"))), td.join("inner.txt").exists()));
    out(q, "fs::remove_dir_all on junction", format!("{}; inner intact={} junction_gone={}", io_s(fs::remove_dir_all(d.join("junc"))), td.join("inner.txt").exists(), !d.join("junc").exists()));
    out(q, "a disk mounted in a folder", "NOT RUN: mounting needs admin.");
    let _ = fs::remove_dir_all(&d);
}

// ---- Q9: what a copy keeps -----------------------------------------------------------------------------------------
fn set_ro(p: &Path, ro: bool) { let mut pm = fs::metadata(p).unwrap().permissions(); pm.set_readonly(ro); fs::set_permissions(p, pm).unwrap(); }
fn q9() {
    let q = "Q9";
    let d = fresh("q9");
    let a = d.join("src.txt"); mk(&a, "payload");
    fs::write(format!("{}:Zone.Identifier", a.display()), "[ZoneTransfer]\r\nZoneId=3\r\n").unwrap();
    fs::write(format!("{}:other", a.display()), "second stream").unwrap();
    let ft = std::time::SystemTime::now() - std::time::Duration::from_secs(86400 * 400);
    File::options().write(true).open(&a).unwrap().set_modified(ft).unwrap();
    set_ro(&a, true);
    let b = d.join("dst.txt");
    out(q, "fs::copy", io_s(fs::copy(&a, &b)));
    let (ma, mb) = (fs::metadata(&a).unwrap(), fs::metadata(&b).unwrap());
    out(q, "modified time kept", format!("{} (src {:?} dst {:?})", ma.modified().unwrap() == mb.modified().unwrap(), ma.modified().unwrap(), mb.modified().unwrap()));
    out(q, "created time kept", format!("{}", ma.created().unwrap() == mb.created().unwrap()));
    out(q, "read-only attribute kept", format!("src={} dst={}", ma.permissions().readonly(), mb.permissions().readonly()));
    out(q, "Zone.Identifier stream (mark of the web) kept", format!("{:?}", fs::read_to_string(format!("{}:Zone.Identifier", b.display())).map_err(|e| e.to_string())));
    out(q, "other named stream kept", format!("{:?}", fs::read_to_string(format!("{}:other", b.display())).map_err(|e| e.to_string())));
    out(q, "clone instead of copy", "none on NTFS; only ReFS (Dev Drive) does block cloning; no ReFS volume present. NOT RUN.");
    out(q, "extended attributes (EA)", "std exposes none; not tested.");
    let _ = set_ro(&a, false); let _ = set_ro(&b, false);
    let _ = fs::remove_dir_all(&d);
}

// ---- Q10: a file kept online ---------------------------------------------------------------------------------------
fn q10() {
    let q = "Q10";
    let home = std::env::var("USERPROFILE").unwrap();
    let od = PathBuf::from(&home).join("OneDrive");
    out(q, "OneDrive root present", format!("{} exists={}", od.display(), od.exists()));
    struct Acc { n: u32, recall: u32, unpinned: u32, pinned: u32, offline: u32, reparse_dirs: u32, sample: Vec<String> }
    fn walk(p: &Path, depth: u32, a: &mut Acc) {
        if depth > 3 || a.n > 4000 { return; }
        let Ok(rd) = fs::read_dir(p) else { return };
        for e in rd.flatten() {
            a.n += 1;
            let path = e.path();
            let at = unsafe { GetFileAttributesW(PCWSTR(w(&path).as_ptr())) };
            if at & 0x400000 != 0 { a.recall += 1; if a.sample.len() < 3 { a.sample.push(format!("{} attrs=0x{at:X}", path.file_name().unwrap().to_string_lossy())); } }
            if at & 0x100000 != 0 { a.unpinned += 1; }
            if at & 0x80000 != 0 { a.pinned += 1; }
            if at & 0x1000 != 0 { a.offline += 1; }
            let isdir = at & 0x10 != 0;
            if isdir && at & 0x400 != 0 { a.reparse_dirs += 1; }
            if isdir && at & 0x400 == 0 { walk(&path, depth + 1, a); }
        }
    }
    let mut a = Acc { n: 0, recall: 0, unpinned: 0, pinned: 0, offline: 0, reparse_dirs: 0, sample: vec![] };
    walk(&od, 0, &mut a);
    out(q, "attribute scan of OneDrive, depth 3, no file opened", format!("entries={} RECALL_ON_DATA_ACCESS(0x400000)={} UNPINNED(0x100000)={} PINNED(0x80000)={} OFFLINE(0x1000)={} reparse dirs not followed={} sample={:?}", a.n, a.recall, a.unpinned, a.pinned, a.offline, a.reparse_dirs, a.sample));
    out(q, "rename / trash / move of a placeholder", "NOT RUN: any placeholder here is the owner's real file and creating a cloud file is out of bounds. Established: kept-online is visible from GetFileAttributesW alone, with no fetch. Rename-fetch, trash destination and move-out behaviour need a sacrificial placeholder from the owner.");
}

// ---- Q11: marks ----------------------------------------------------------------------------------------------------
fn set_attr(p: &Path, a: u32) { unsafe { let _ = SetFileAttributesW(PCWSTR(w(p).as_ptr()), FILE_FLAGS_AND_ATTRIBUTES(a)); } }
fn q11() {
    let q = "Q11";
    for (label, attr) in [("read-only (0x1)", 0x1u32), ("hidden (0x2)", 0x2), ("system (0x4)", 0x4), ("read-only+system+hidden (0x7)", 0x7)] {
        let d = fresh("q11");
        let mk_marked = |n: &str| { let p = d.join(n); mk(&p, "m"); set_attr(&p, attr); p };
        let p = mk_marked("m1.txt");
        out(q, &format!("{label}: fs::rename"), format!("{}; dir={}", io_s(fs::rename(&p, d.join("m1r.txt"))), names(&d)));
        let p2 = mk_marked("m2.txt");
        out(q, &format!("{label}: fs::remove_file"), format!("{}; exists_after={}", io_s(fs::remove_file(&p2)), p2.exists()));
        let p3 = mk_marked("m3.txt");
        report_ts(q, &format!("{label}: recycle, FOF_NO_UI|RECYCLEONDELETE"), &p3);
        purge_stem("m3.txt");
        for e in fs::read_dir(&d).unwrap().flatten() { set_attr(&e.path(), 0x80); }
        let _ = fs::remove_dir_all(&d);
    }
    out(q, "macOS locked flag (uchg)", "macOS part, NOT RUN here.");
}

// ---- Q12 / Q14: in use, and Marxy's own holds -----------------------------------------------------------------------
fn open_share(p: &Path, share: u32) -> io::Result<File> { OpenOptions::new().read(true).write(true).share_mode(share).open(p) }
fn q12() {
    let q = "Q12";
    for (label, share) in [("share none (0)", 0u32), ("share read|write (3, no delete)", 3), ("share read|write|delete (7, Rust std's default)", 7)] {
        let d = fresh("q12");
        let f = d.join("held.txt"); mk(&f, "h");
        let h = open_share(&f, share).unwrap();
        out(q, &format!("open with {label}: fs::rename"), format!("{}; dir={}", io_s(fs::rename(&f, d.join("moved.txt"))), names(&d)));
        let cur = if f.exists() { f.clone() } else { d.join("moved.txt") };
        out(q, &format!("open with {label}: fs::remove_file"), format!("{}; exists_after={}", io_s(fs::remove_file(&cur)), cur.exists()));
        if cur.exists() { report_ts(q, &format!("open with {label}: recycle"), &cur); purge_stem("held.txt"); purge_stem("moved.txt"); }
        drop(h);
        let _ = fs::remove_dir_all(&d);
    }
    let d = fresh("q12f");
    let fd = d.join("tree"); fs::create_dir_all(fd.join("sub")).unwrap();
    for n in ["a.txt", "b.txt", "sub/c.txt", "sub/d.txt", "z-locked.txt"] { mk(&fd.join(n), "x"); }
    let h = open_share(&fd.join("z-locked.txt"), 3).unwrap();
    out(q, "folder with one file open (share 3): fs::rename of the folder", format!("{}; parent={}", io_s(fs::rename(&fd, d.join("tree2"))), names(&d)));
    let fd = if fd.exists() { fd } else { d.join("tree2") };
    report_ts(q, "same folder: recycle", &fd);
    out(q, "   after the recycle attempt", format!("folder exists={} contents={} sub={}", fd.exists(), names(&fd), names(&fd.join("sub"))));
    purge_stem("tree");
    if fd.exists() {
        out(q, "same folder: fs::remove_dir_all (permanent delete)", io_s(fs::remove_dir_all(&fd)));
        out(q, "   after remove_dir_all", format!("folder exists={} contents={} sub={}", fd.exists(), names(&fd), names(&fd.join("sub"))));
    }
    drop(h);
    let cwd = d.join("cwdtree"); fs::create_dir(&cwd).unwrap();
    let mut child = Command::new("cmd").args(["/c", "ping -n 20 127.0.0.1 >nul"]).current_dir(&cwd).spawn().unwrap();
    std::thread::sleep(std::time::Duration::from_millis(800));
    out(q, "folder is another process's current directory: fs::rename", io_s(fs::rename(&cwd, d.join("cwdtree2"))));
    let c2 = if cwd.exists() { cwd.clone() } else { d.join("cwdtree2") };
    report_ts(q, "   same folder: recycle", &c2);
    purge_stem("cwdtree");
    out(q, "   fs::remove_dir_all", io_s(fs::remove_dir_all(&c2)));
    let _ = child.kill(); let _ = child.wait();
    let _ = fs::remove_dir_all(&d);
}
fn q14() {
    let q = "Q14";
    let d = fresh("q14");
    let watched = d.join("watched"); fs::create_dir(&watched).unwrap();
    mk(&watched.join("doc.md"), "d");
    // the handle `notify` opens for ReadDirectoryChangesW: FILE_LIST_DIRECTORY, share read|write|delete, backup semantics, overlapped
    let hd = unsafe { CreateFileW(PCWSTR(w(&watched).as_ptr()), 0x1, FILE_SHARE_MODE(7), None, OPEN_EXISTING, FILE_FLAG_BACKUP_SEMANTICS | FILE_FLAG_OVERLAPPED, None).unwrap() };
    out(q, "a watch-style handle on the folder: rename a file inside", format!("{}; dir={}", io_s(fs::rename(watched.join("doc.md"), watched.join("doc2.md"))), names(&watched)));
    out(q, "   rename the watched folder itself", format!("{}; parent={}", io_s(fs::rename(&watched, d.join("watched2"))), names(&d)));
    let w2 = if watched.exists() { watched.clone() } else { d.join("watched2") };
    report_ts(q, "   recycle the watched folder", &w2);
    out(q, "   after recycle attempt", format!("exists={} parent={}", w2.exists(), names(&d)));
    purge_stem("watched");
    unsafe { let _ = CloseHandle(hd); }
    let f = d.join("clip.bin"); mk(&f, "v");
    let rd = OpenOptions::new().read(true).share_mode(7).open(&f).unwrap();
    out(q, "a viewer holding the file open for reading with share read|write|delete: rename", io_s(fs::rename(&f, d.join("clip2.bin"))));
    let f2 = if f.exists() { f.clone() } else { d.join("clip2.bin") };
    report_ts(q, "   recycle", &f2);
    purge_stem("clip");
    drop(rd);
    let g = d.join("strict.bin"); mk(&g, "s");
    let strict = OpenOptions::new().read(true).share_mode(1).open(&g).unwrap();
    out(q, "a viewer holding the file with share READ only: rename", io_s(fs::rename(&g, d.join("strict2.bin"))));
    drop(strict);
    out(q, "a video playing in the app's WebView2", "NOT RUN: needs the app and a person; the rows above (share 7) are the expected case.");
    let _ = fs::remove_dir_all(&d);
}

// ---- Q13: long and odd names ---------------------------------------------------------------------------------------
fn q13() {
    let q = "Q13";
    let d = fresh("q13");
    let mut deep = d.clone();
    while deep.as_os_str().len() < 300 { deep = deep.join("a-directory-with-a-longish-name"); }
    out(q, &format!("create a path of {} chars (MAX_PATH 260)", deep.as_os_str().len()), io_s(fs::create_dir_all(&deep)));
    let lf = deep.join("long-file.txt");
    out(q, "write the file (std prefixes \\\\?\\ itself)", io_s(fs::write(&lf, "L")));
    out(q, "GetFileAttributesW with the plain long path", attrs(&lf));
    out(q, "fs::rename in the long folder", io_s(fs::rename(&lf, deep.join("long-file2.txt"))));
    let lf = deep.join("long-file2.txt");
    out(q, "MoveFileExW plain long path (no prefix)", move_noreplace(&lf, &deep.join("long-file3.txt")));
    let lf = deep.join("long-file2.txt");
    let pre0 = |p: &Path| PathBuf::from(format!("\\\\?\\{}", p.display()));
    out(q, "plain long path exists (Path::exists, std prefixes it)", format!("{}", lf.exists()));
    report_ts(q, "recycle of the long path, plain form", &lf);
    report_ts(q, "recycle of the long path, \\\\?\\ form", &pre0(&lf));
    out(q, "   in the bin?", bin_find("long-file2").map(|(n, f, p, _)| format!("{n} from={f} path={p}")).unwrap_or("not found".into()));
    if lf.exists() {
        let (r, l) = recycle(&lf, NO_UI | RECYCLE);
        out(q, "IFileOperation recycle of the long path, plain form", format!("{r}; {}; exists_after={}", l.join(" ; "), lf.exists()));
        out(q, "   in the bin?", bin_find("long-file2").map(|(n, f, p, _)| format!("{n} from={f} path={p}")).unwrap_or("not found".into()));
    }
    purge_stem("long-file");
    let top = d.join("a-directory-with-a-longish-name");
    report_ts(q, "recycle the top folder of the over-260 tree", &top);
    out(q, "   after", format!("exists={}", top.exists()));
    purge_stem("a-directory-with-a-longish-name");
    let pre = |p: &Path| PathBuf::from(format!("\\\\?\\{}", p.display()));
    let d2 = fresh("q13b");
    for (label, name) in [("name ending in a dot", "dot."), ("name ending in a space", "space "), ("reserved name NUL.txt", "NUL.txt")] {
        let p = d2.join(name);
        out(q, &format!("create {label} without prefix"), io_s(fs::write(&p, "x")));
        out(q, &format!("create {label} with \\\\?\\ prefix"), io_s(fs::write(pre(&p), "x")));
        out(q, &format!("   {label}: exists plain/prefixed"), format!("{}/{}; dir={}", p.exists(), pre(&p).exists(), names(&d2)));
        if pre(&p).exists() {
            let r = recycle_ts(&pre(&p));
            out(q, &format!("   {label}: recycle (prefixed)"), format!("{r}; still there={}", pre(&p).exists()));
            purge_stem(name.trim());
            if pre(&p).exists() {
                out(q, &format!("   {label}: recycle (plain path)"), recycle_ts(&p));
                out(q, &format!("   {label}: rename (prefixed) to ok.txt"), io_s(fs::rename(pre(&p), pre(&d2.join("ok.txt")))));
                let _ = fs::remove_file(pre(&d2.join("ok.txt")));
                let _ = fs::write(pre(&p), "x");
                out(q, &format!("   {label}: delete (prefixed remove_file)"), format!("{}; still there={}", io_s(fs::remove_file(pre(&p))), pre(&p).exists()));
                let _ = fs::write(pre(&p), "x");
                out(q, &format!("   {label}: delete (plain remove_file)"), format!("{}; still there={}", io_s(fs::remove_file(&p)), pre(&p).exists()));
            }
        }
    }
    purge_stem("");
    out(q, "bin cleaned of this question's own items", format!("left={}", bin_items().iter().any(|(_, f, ..)| f.to_lowercase().starts_with(&scratch_root().to_string_lossy().to_lowercase()))));
    let _ = fs::remove_dir_all(pre(&d));
    let _ = fs::remove_dir_all(pre(&d2));
}

fn main() {
    unsafe { let _ = CoInitializeEx(None, COINIT_APARTMENTTHREADED); }
    let arg = std::env::args().nth(1).unwrap_or("all".into());
    *LOG.lock().unwrap() = File::options().create(true).append(true).open("results.txt").ok();
    let all: &[(&str, fn())] = &[("q1", q1), ("q2", q2), ("q3", q3), ("q2x", q2x), ("q6", q6), ("q7", q7), ("q8", q8), ("q9", q9), ("q10", q10), ("q11", q11), ("q12", q12), ("q13", q13), ("q14", q14)];
    if arg == "purge" { purge(); return; }
    for (n, f) in all { if (arg == "all" && *n != "q2x") || arg == *n { out("--", "start", *n); f(); } }
}
