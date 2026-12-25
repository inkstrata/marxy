//! The app's own address, and the two things only a page at it may do: be shown in the window, and call a command.
//!
//! Tauri answers a command asked for by any "local" page, and it counts every scheme Marxy registers as local: a page
//! at `marxy-file:` would be answered as the app is. So each command passes `answer_only_the_app` first, which goes by
//! the address of whoever asks.
//!
//! There are two ways to ask, and each carries its sender's address differently:
//! - **A request to Tauri's `ipc:` scheme**, the ordinary way. The engine writes the `Origin` header, a page cannot, and
//!   it names the frame that asks: a frame at one of Marxy's other addresses is told apart from the app around it.
//! - **A posted message**, Tauri's fallback when that request fails. It has no such header, so the window's address is
//!   what is judged. A frame gets nowhere this way: WebView2 hands the host only the window's own messages, and on
//!   WebKit a frame is not given the key Tauri asks every message for.
//!
//! The one command answered before this is asked is Tauri's own `plugin:__TAURI_CHANNEL__|fetch`, which hands whoever
//! asks a message left waiting because it was long. No event is left there (`events::send_as_script`); a long answer to a
//! posted message still is, for as long as the page takes to fetch it. Nothing else is left to Tauri: the capability grants
//! no plugin command.

use std::io::Write;
use std::sync::atomic::{AtomicU32, Ordering};

use tauri::http::{header::ORIGIN, HeaderMap};
use tauri::ipc::Invoke;
use tauri::{Runtime, Url};

/// What a refused page is told.
pub const REFUSED: &str = "refused: Marxy's commands answer its own page only";
/// How many refusals are written to the log: a page that keeps asking must not fill it.
const LOGGED_AT_MOST: u32 = 50;

/// Whether `url` is the app's own page; a debug build's also comes from the dev server, on whatever port it was given.
/// In a release build a page on localhost is some other local server, never the app.
pub fn is_own(url: &Url, debug: bool) -> bool {
    match url.scheme() {
        "tauri" => url.host_str() == Some("localhost"),
        "http" | "https" => match url.host_str() {
            Some("tauri.localhost") => url.port().is_none(),
            Some("localhost") | Some("127.0.0.1") => debug,
            _ => false,
        },
        _ => false,
    }
}

/// `commands`, answered only when the app's own page asks; any other page is refused, and the refusal logged.
pub fn answer_only_the_app<R: Runtime>(
    commands: impl Fn(Invoke<R>) -> bool + Send + Sync + 'static,
) -> impl Fn(Invoke<R>) -> bool + Send + Sync + 'static {
    move |invoke| {
        let window = invoke.message.webview_ref().url().ok();
        match stranger(
            invoke.message.headers(),
            window.as_ref(),
            cfg!(debug_assertions),
        ) {
            None => commands(invoke),
            Some(address) => {
                log_refusal(invoke.message.command(), &address);
                invoke.resolver.reject(REFUSED);
                true
            }
        }
    }
}

/// The address that is not the app's, when whoever asks is not the app's page. The window must be at the app's own
/// address, and so must every `Origin` the request carries.
fn stranger(headers: &HeaderMap, window: Option<&Url>, debug: bool) -> Option<String> {
    match window {
        Some(url) if is_own(url, debug) => {}
        Some(url) => return Some(place(url)),
        None => return Some("a window with no address".into()),
    }
    headers.get_all(ORIGIN).iter().find_map(|origin| {
        let origin = origin.to_str().unwrap_or("an address that is not text");
        match Url::parse(origin) {
            Ok(url) if is_own(&url, debug) => None,
            Ok(url) => Some(place(&url)),
            Err(_) => Some(origin.chars().take(80).collect()),
        }
    })
}

/// A page's scheme and host: its path can name a file of the reader's, which a log need not hold.
fn place(url: &Url) -> String {
    format!("{}://{}", url.scheme(), url.host_str().unwrap_or(""))
}

fn log_refusal(command: &str, address: &str) {
    static LOGGED: AtomicU32 = AtomicU32::new(0);
    if LOGGED.load(Ordering::Relaxed) >= LOGGED_AT_MOST {
        return;
    }
    LOGGED.fetch_add(1, Ordering::Relaxed);
    let command: String = command.chars().take(80).collect();
    // `{:?}` keeps a line break in a made-up name from writing a line of its own; a closed stderr is not a failure.
    let _ = writeln!(
        std::io::stderr(),
        "marxy: refused the command {command:?} to a page at {address:?}"
    );
}

#[cfg(test)]
mod tests {
    use super::{answer_only_the_app, is_own, stranger, REFUSED};
    use tauri::http::{HeaderMap, HeaderValue};
    use tauri::ipc::{CallbackFn, Invoke, InvokeBody};
    use tauri::test::{get_ipc_response, mock_builder, mock_context, noop_assets, MockRuntime};
    use tauri::webview::InvokeRequest;
    use tauri::{WebviewUrl, WebviewWindow, WebviewWindowBuilder};

    #[tauri::command]
    fn ping() -> &'static str {
        "answered"
    }

    /// The app's page and a page at one of its schemes, as this system's webview spells them.
    const OWN: &str = if cfg!(windows) {
        "http://tauri.localhost"
    } else {
        "tauri://localhost"
    };
    const FILE_PAGE: &str = if cfg!(windows) {
        "http://marxy-file.localhost"
    } else {
        "marxy-file://localhost"
    };

    fn commands() -> impl Fn(Invoke<MockRuntime>) -> bool + Send + Sync + 'static {
        tauri::generate_handler![ping]
    }

    /// A window at `at` of an app with Marxy's schemes registered, whose commands are `handler`.
    fn window(
        handler: impl Fn(Invoke<MockRuntime>) -> bool + Send + Sync + 'static,
        at: WebviewUrl,
    ) -> (tauri::App<MockRuntime>, WebviewWindow<MockRuntime>) {
        let page = |_: tauri::UriSchemeContext<'_, MockRuntime>, _| {
            tauri::http::Response::new(Vec::<u8>::new())
        };
        let app = mock_builder()
            .register_uri_scheme_protocol(crate::file_scheme::SCHEME, page)
            .register_uri_scheme_protocol(crate::remote::SCHEME, page)
            .invoke_handler(handler)
            .build(mock_context(noop_assets()))
            .expect("app");
        let window = WebviewWindowBuilder::new(&app, "main", at)
            .build()
            .expect("window");
        (app, window)
    }

    /// `ping`, asked for by a page at `from` as Tauri hands it on: with the `Origin` the engine wrote, or posted.
    fn ask(
        window: &WebviewWindow<MockRuntime>,
        from: &str,
        posted: bool,
    ) -> Result<String, String> {
        let mut headers = HeaderMap::new();
        if !posted {
            headers.insert("Origin", HeaderValue::from_str(from).unwrap());
        }
        get_ipc_response(
            window,
            InvokeRequest {
                cmd: "ping".into(),
                callback: CallbackFn(0),
                error: CallbackFn(1),
                url: from.parse().unwrap(),
                body: InvokeBody::default(),
                headers,
                invoke_key: tauri::test::INVOKE_KEY.to_string(),
            },
        )
        .map(|b| b.deserialize::<String>().unwrap())
        .map_err(|e| e.as_str().unwrap_or_default().to_string())
    }

    #[test]
    fn a_page_at_one_of_marxys_own_schemes_is_refused_a_command_tauri_would_answer() {
        let (_app, bare) = window(commands(), WebviewUrl::default());
        assert_eq!(
            ask(&bare, FILE_PAGE, false),
            Ok("answered".into()),
            "the control: Tauri alone takes the page for the app"
        );
        let (_app, held) = window(answer_only_the_app(commands()), WebviewUrl::default());
        assert_eq!(ask(&held, FILE_PAGE, false), Err(REFUSED.into()));
        assert_eq!(ask(&held, OWN, false), Ok("answered".into()));
        assert_eq!(
            ask(&held, OWN, true),
            Ok("answered".into()),
            "Tauri's fallback, posted by the app's page, is answered"
        );
    }

    #[test]
    fn a_window_that_left_the_app_is_refused_however_it_asks() {
        let away =
            || WebviewUrl::CustomProtocol("marxy-file://localhost/page.html".parse().unwrap());
        let (_app, bare) = window(commands(), away());
        assert_eq!(ask(&bare, FILE_PAGE, true), Ok("answered".into()));
        let (_app, held) = window(answer_only_the_app(commands()), away());
        assert_eq!(ask(&held, FILE_PAGE, true), Err(REFUSED.into()));
        assert_eq!(ask(&held, FILE_PAGE, false), Err(REFUSED.into()));
        assert_eq!(
            ask(&held, OWN, false),
            Err(REFUSED.into()),
            "naming the app does not make a page it"
        );
    }

    #[test]
    fn every_origin_a_request_carries_must_be_the_apps() {
        let own = OWN.parse().unwrap();
        let with = |origins: &[&[u8]]| {
            let mut headers = HeaderMap::new();
            for o in origins {
                headers.append("Origin", HeaderValue::from_bytes(o).unwrap());
            }
            stranger(&headers, Some(&own), false)
        };
        assert_eq!(with(&[]), None);
        assert_eq!(with(&[OWN.as_bytes()]), None);
        assert_eq!(
            with(&[b"marxy-remote://localhost"]).as_deref(),
            Some("marxy-remote://localhost")
        );
        assert_eq!(
            with(&[b"null"]).as_deref(),
            Some("null"),
            "a sealed frame's origin"
        );
        assert_eq!(
            with(&[OWN.as_bytes(), b"marxy-file://localhost/a%20file"]).as_deref(),
            Some("marxy-file://localhost"),
            "one of two, said without its path"
        );
        assert!(with(&[b"\xff"]).is_some());
        assert!(stranger(&HeaderMap::new(), None, false).is_some());
    }

    #[test]
    fn a_dev_server_is_the_app_in_a_debug_build_only_and_marxys_schemes_never_are() {
        for debug in [false, true] {
            assert!(is_own(
                &"tauri://localhost/index.html".parse().unwrap(),
                debug
            ));
            assert!(is_own(&"http://tauri.localhost/".parse().unwrap(), debug));
            for no in [
                "marxy-file://localhost/x",
                "http://marxy-file.localhost/x",
                "http://marxy-remote.localhost/x",
                "http://tauri.localhost:8080/",
                "tauri://example.org/",
                "about:srcdoc",
                "https://example.org/",
            ] {
                assert!(!is_own(&no.parse().unwrap(), debug), "{no}");
            }
            assert_eq!(
                is_own(&"http://localhost:1420/".parse().unwrap(), debug),
                debug
            );
        }
    }
}
