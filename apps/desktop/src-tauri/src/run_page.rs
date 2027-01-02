//! `marxy-run://`, where an HTML page whose scripts the reader allowed is loaded from, into a sandboxed frame.
//!
//! **What holds the page** is four things, and none of them is the page's own:
//! - **The frame keeps no origin** (`sandbox="allow-scripts"`, and the policy below says it again), so it has no storage,
//!   cannot touch the window around it, and is no page of Marxy's to Tauri or to own_address.rs. On WebView2 a frame that
//!   kept its origin would hold every command.
//! - **Every answer carries the page's policy** (`policy`): its own scripts, styles and pictures, no connection, no frame,
//!   no form sent. A frame loaded from an address takes nothing from the app's policy.
//! - **The app's policy** (tauri.conf.json, `frame-src`) lets a frame go nowhere but here, so a page that sends itself to
//!   a web address, with what it read in the address, goes nowhere.
//! - **The engine's own way out is closed**, which no policy does: WebRTC (`viewers/way-out.ts` asks before a page may run).
//!
//! **What a page reads** is itself and the files of its folder, by an address nobody can guess: every such frame's origin
//! is `null`, so who asks cannot be told, and the address is what tells one page's folder from another's. The files are
//! judged and read by file_scheme.rs, as a document's pictures are, over a set that holds that folder alone.

use std::collections::VecDeque;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, RwLock};

use tauri::http::{header, HeaderValue, Method, Request, Response, StatusCode};
use tauri::{Manager, Runtime, State};

use crate::commands::lockdown::{Lockdown, Reach};
use crate::error::ShellError;
use crate::file_scheme;
use crate::scope::{self, served, OpenedSet};

pub const SCHEME: &str = "marxy-run";
/// The scheme as this system's webview spells it, in an address and in a policy. In a frame with no origin WebKit takes
/// neither `'self'` nor `*` for it, so the policy names it outright.
const BASE: &str = if cfg!(windows) {
    "http://marxy-run.localhost"
} else {
    "marxy-run://localhost"
};
/// The most pages held at once; past it the oldest is let go, and its frame loads nothing more.
const HELD_AT_ONCE: usize = 16;
/// The largest page run. What a page draws from its own text is small; its pictures are files beside it.
pub const MAX_PAGE_BYTES: usize = 32 * 1024 * 1024;
/// Where a page finds the faces Marxy ships: no file's name, since a page's folder is never asked for a dot name.
const FONTS: &str = ".marxy-fonts/";

/// A page that runs: its text as the reader has it, saved or not, and the folder it sits in.
struct Page {
    id: String,
    /// Its file's name, as its address has it.
    name: String,
    text: Arc<Vec<u8>>,
    folder: PathBuf,
}

/// The pages that run now.
#[derive(Default)]
pub struct Running(Mutex<VecDeque<Page>>);

impl Running {
    fn held<T>(&self, ask: impl FnOnce(&mut VecDeque<Page>) -> T) -> T {
        ask(&mut self.0.lock().unwrap_or_else(|e| e.into_inner()))
    }

    /// Whether `url` is a page that runs now, for the navigation guard.
    pub fn has(&self, url: &tauri::Url) -> bool {
        let Some(path) = url.as_str().strip_prefix(BASE) else {
            return false;
        };
        let id = path.trim_start_matches('/').split('/').next().unwrap_or("");
        self.held(|pages| pages.iter().any(|p| p.id == id))
    }
}

/// An id the app's page made with the browser's own random numbers (`crypto.randomUUID`).
fn is_id(id: &str) -> bool {
    id.len() == 36 && id.bytes().all(|b| b.is_ascii_hexdigit() || b == b'-')
}

fn percent_encode(name: &str) -> String {
    let mut out = String::with_capacity(name.len());
    for b in name.bytes() {
        if b.is_ascii_alphanumeric() || b"-_.~".contains(&b) {
            out.push(b as char);
        } else {
            out.push_str(&format!("%{b:02X}"));
        }
    }
    out
}

/// The policy of the page `id`. `sandbox` says again what the frame's own attribute says, for an address that is ever
/// loaded anywhere else.
fn policy(id: &str) -> String {
    let own = format!("{BASE}/{id}/");
    format!(
        "default-src 'none'; script-src {own} 'unsafe-inline' 'unsafe-eval'; style-src {own} 'unsafe-inline'; \
         img-src {own} data: blob:; font-src {own} data:; media-src {own} data: blob:; connect-src 'none'; \
         worker-src 'none'; frame-src 'none'; object-src 'none'; form-action 'none'; base-uri 'none'; sandbox allow-scripts"
    )
}

fn empty(code: StatusCode) -> Response<Vec<u8>> {
    let mut response = Response::new(Vec::new());
    *response.status_mut() = code;
    response
}

/// What a script or a style must be called to be taken as one: file_scheme.rs knows the kinds a document shows, and these
/// are only ever a page's.
fn type_of(name: &str) -> Option<&'static str> {
    let ext = name.rsplit_once('.')?.1.to_ascii_lowercase();
    Some(match ext.as_str() {
        "js" | "mjs" => "text/javascript; charset=utf-8",
        "css" => "text/css; charset=utf-8",
        "json" => "application/json",
        _ => return None,
    })
}

/// The path `rest` names below a folder, or None for one that is not a plain walk down: a climb, an empty step, or on
/// Windows a step that names a drive, a stream or a folder of its own.
fn walk(rest: &str) -> Option<PathBuf> {
    let mut path = PathBuf::new();
    for step in rest.split('/') {
        let odd = cfg!(windows) && step.contains(['\\', ':']);
        if step.is_empty() || step == "." || step == ".." || step.contains('\0') || odd {
            return None;
        }
        path.push(step);
    }
    Some(path)
}

/// A file beside the page, by `rest` of its address. Another HTML page is not one: nothing runs because a page that runs
/// led to it, and the reader opens it by itself.
fn beside(folder: &Path, rest: &str, request: &Request<Vec<u8>>) -> Response<Vec<u8>> {
    let Some(rel) = walk(rest) else {
        return empty(StatusCode::FORBIDDEN);
    };
    let html = rel.extension().and_then(|e| e.to_str()).is_some_and(|e| {
        ["html", "htm", "xhtml", "xht", "shtml"].contains(&e.to_ascii_lowercase().as_str())
    });
    // In the home folder or a drive's root, only what lies directly beside the page.
    let far = rel.components().count() > 1 && served::too_wide(folder, served::home().as_deref());
    if html || far {
        return empty(StatusCode::FORBIDDEN);
    }
    let Some(path) = folder.join(&rel).to_str().map(percent_encode) else {
        return empty(StatusCode::NOT_FOUND);
    };
    let mut asked = Request::builder()
        .method(request.method())
        .uri(format!("http://marxy-file.localhost/{path}"));
    for name in [
        header::RANGE,
        header::IF_RANGE,
        header::IF_NONE_MATCH,
        header::ORIGIN,
    ] {
        if let Some(value) = request.headers().get(&name) {
            asked = asked.header(name, value);
        }
    }
    let Ok(asked) = asked.body(Vec::new()) else {
        return empty(StatusCode::BAD_REQUEST);
    };
    let mut set = OpenedSet::default();
    set.add_folder(folder, folder.to_path_buf());
    let mut response = file_scheme::respond(&asked, &RwLock::new(set), None);
    if let Some(kind) = type_of(rest) {
        response
            .headers_mut()
            .insert(header::CONTENT_TYPE, HeaderValue::from_static(kind));
    }
    response
}

/// The answer to one request. `font` gives a face Marxy ships, by its file's name.
fn respond(
    request: &Request<Vec<u8>>,
    running: &Running,
    font: impl FnOnce(&str) -> Option<Vec<u8>>,
) -> Response<Vec<u8>> {
    if request.method() != Method::GET && request.method() != Method::HEAD {
        return empty(StatusCode::METHOD_NOT_ALLOWED);
    }
    let path = request.uri().path().trim_start_matches('/');
    let Some((id, rest)) = path.split_once('/') else {
        return empty(StatusCode::NOT_FOUND);
    };
    let Some((text, folder)) = running.held(|pages| {
        let page = pages.iter().find(|p| p.id == id)?;
        Some((
            (page.name == rest).then(|| page.text.clone()),
            page.folder.clone(),
        ))
    }) else {
        return empty(StatusCode::NOT_FOUND);
    };
    let mut response = if let Some(text) = text {
        let mut page = Response::new(text.to_vec());
        let headers = page.headers_mut();
        headers.insert(
            header::CONTENT_TYPE,
            HeaderValue::from_static("text/html; charset=utf-8"),
        );
        if let Ok(policy) = policy(id).parse() {
            headers.insert(header::CONTENT_SECURITY_POLICY, policy);
        } else {
            return empty(StatusCode::INTERNAL_SERVER_ERROR);
        }
        page
    } else {
        let Ok(rest) = crate::percent_decode(rest) else {
            return empty(StatusCode::BAD_REQUEST);
        };
        match rest.strip_prefix(FONTS) {
            Some(name) => match font(name) {
                Some(face) => {
                    let kind = file_scheme::content_type(Path::new(name), &face);
                    let mut response = Response::new(face);
                    response
                        .headers_mut()
                        .insert(header::CONTENT_TYPE, HeaderValue::from_static(kind));
                    response
                }
                None => return empty(StatusCode::NOT_FOUND),
            },
            None => beside(&folder, &rest, request),
        }
    };
    let headers = response.headers_mut();
    headers.insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
    headers.insert(
        header::X_CONTENT_TYPE_OPTIONS,
        HeaderValue::from_static("nosniff"),
    );
    headers.insert(
        header::REFERRER_POLICY,
        HeaderValue::from_static("no-referrer"),
    );
    // A name looked up ahead of a link is a message to whoever answers for it, and no policy governs it.
    headers.insert(
        header::X_DNS_PREFETCH_CONTROL,
        HeaderValue::from_static("off"),
    );
    // A font and a module script are asked for as another origin's, and the page's is `null`. The address is the secret.
    headers.insert(
        header::ACCESS_CONTROL_ALLOW_ORIGIN,
        HeaderValue::from_static("*"),
    );
    response
}

pub fn handle<R: Runtime>(
    ctx: tauri::UriSchemeContext<'_, R>,
    request: Request<Vec<u8>>,
    responder: tauri::UriSchemeResponder,
) {
    let app = ctx.app_handle().clone();
    tauri::async_runtime::spawn_blocking(move || {
        // Dropped unanswered, a request leaves the frame waiting for good.
        let answer = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
            if app.state::<Lockdown>().on() {
                return empty(StatusCode::FORBIDDEN);
            }
            respond(&request, &app.state::<Running>(), |name| {
                let face = name.ends_with(".ttf") || name.ends_with(".woff2");
                let asset = (face && !name.contains('/'))
                    .then(|| app.asset_resolver().get(format!("fonts/{name}")))??;
                Some(asset.bytes)
            })
        }));
        responder.respond(answer.unwrap_or_else(|_| empty(StatusCode::INTERNAL_SERVER_ERROR)));
    });
}

/// Whether the navigation guard lets a frame load `url`. WebKit asks it about every frame, by the address alone;
/// WebView2 asks about the window only, which never shows a page that runs.
pub fn may_load<R: Runtime>(webview: &tauri::Webview<R>, url: &tauri::Url) -> bool {
    !cfg!(windows) && webview.try_state::<Running>().is_some_and(|r| r.has(url))
}

/// The header that names the page: the id its address will have.
const ID_HEADER: &str = "x-marxy-run-id";

/// Holds the request's raw body as the page of the file at `x-marxy-path`, which the reader opened, and answers with the
/// address a sandboxed frame loads it from. What the reader allowed is the page's to ask (`trust.json`); that a page runs
/// nowhere but in such a frame is this file's head.
#[tauri::command]
pub async fn run_page(
    lockdown: State<'_, Lockdown>,
    running: State<'_, Running>,
    request: tauri::ipc::Request<'_>,
) -> Result<String, ShellError> {
    lockdown.check(Reach::Page)?;
    let (path, text) = crate::write_request("run_page", &request)?;
    let id = request
        .headers()
        .get(ID_HEADER)
        .and_then(|v| v.to_str().ok())
        .filter(|id| is_id(id))
        .ok_or_else(|| ShellError::invalid(&path, format!("run_page: {ID_HEADER} is not an id")))?
        .to_string();
    if text.len() > MAX_PAGE_BYTES {
        return Err(ShellError::invalid(
            &path,
            format!(
                "the page is larger than {} MB",
                MAX_PAGE_BYTES / 1024 / 1024
            ),
        ));
    }
    let text = Arc::new(text.to_vec());
    let asked = path.clone();
    let at = crate::commands::fs::off_main(move || {
        served::open_judged(scope::opened(), &asked).map(|(_, at)| at)
    })
    .await
    .map_err(|e| ShellError::io(&path, e))??;
    let (Some(folder), Some(name)) = (at.parent(), at.file_name().and_then(|n| n.to_str())) else {
        return Err(ShellError::invalid(&path, "not a page on disk"));
    };
    let name = percent_encode(name);
    let address = format!("{BASE}/{id}/{name}");
    let page = Page {
        id,
        name,
        text,
        folder: folder.to_path_buf(),
    };
    running.held(|pages| {
        pages.retain(|p| p.id != page.id);
        pages.push_back(page);
        while pages.len() > HELD_AT_ONCE {
            pages.pop_front();
        }
    });
    Ok(address)
}

/// Lets go of a page: its address answers nothing from now on.
#[tauri::command]
pub fn stop_page(running: State<'_, Running>, id: String) {
    running.held(|pages| pages.retain(|p| p.id != id));
}

#[cfg(test)]
#[path = "run_page_tests.rs"]
mod tests;
