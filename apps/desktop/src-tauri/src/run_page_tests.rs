use super::*;
use std::fs;

const ID: &str = "0f8fad5b-d9cb-469f-a165-70867728950e";

/// A page's folder inside a folder of its own, both removed when the test ends.
struct Scratch(PathBuf);

impl Scratch {
    fn new(name: &str) -> Self {
        let dir = std::env::temp_dir().join(format!("marxy-run-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(dir.join("site/sub")).unwrap();
        let dir = dunce::canonicalize(dir).unwrap();
        fs::write(dir.join("outside.js"), "outside").unwrap();
        fs::write(dir.join("site/page one.html"), "on disk").unwrap();
        fs::write(dir.join("site/other.html"), "<script>1</script>").unwrap();
        fs::write(dir.join("site/app.js"), "beside").unwrap();
        fs::write(dir.join("site/.env"), "KEY=1").unwrap();
        fs::write(dir.join("site/sub/look.css"), "b{}").unwrap();
        Self(dir)
    }

    fn running(&self, text: &str) -> Running {
        let running = Running::default();
        running.held(|p| {
            p.push_back(Page {
                id: ID.into(),
                name: percent_encode("page one.html"),
                text: Arc::new(text.into()),
                folder: self.0.join("site"),
            })
        });
        running
    }
}

impl Drop for Scratch {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

fn get(running: &Running, rest: &str) -> Response<Vec<u8>> {
    let request = Request::builder()
        .uri(format!("{BASE}/{rest}"))
        .body(Vec::new())
        .unwrap();
    respond(&request, running, |name| {
        (name == "Inter.woff2").then(|| b"wOF2face".to_vec())
    })
}

#[test]
fn the_page_is_the_text_it_was_handed_under_a_policy_that_lets_nothing_out() {
    let dir = Scratch::new("text");
    let running = dir.running("not saved yet");
    let page = get(&running, &format!("{ID}/page%20one.html?a=1"));
    assert_eq!(page.status(), StatusCode::OK);
    assert_eq!(page.body(), b"not saved yet");
    assert_eq!(
        page.headers()[header::CONTENT_TYPE],
        "text/html; charset=utf-8"
    );
    let policy = page.headers()[header::CONTENT_SECURITY_POLICY]
        .to_str()
        .unwrap();
    let rules: Vec<&str> = policy.split("; ").collect();
    for rule in [
        "default-src 'none'",
        "connect-src 'none'",
        "worker-src 'none'",
        "frame-src 'none'",
        "object-src 'none'",
        "form-action 'none'",
        "base-uri 'none'",
        // Never `allow-same-origin`: on WebView2 a frame that keeps its origin has every command.
        "sandbox allow-scripts",
    ] {
        assert!(rules.contains(&rule), "{rule} in {policy}");
    }
    // The only address named anywhere is this page's own.
    let named: Vec<&str> = policy
        .split([' ', ';'])
        .filter(|s| s.contains("//"))
        .collect();
    assert_eq!(named, vec![format!("{BASE}/{ID}/"); 5]);
    assert_eq!(page.headers()[header::X_DNS_PREFETCH_CONTROL], "off");
    assert_eq!(page.headers()[header::REFERRER_POLICY], "no-referrer");
}

#[test]
fn files_of_its_folder_are_served_as_what_they_are_and_nothing_above_or_hidden_is() {
    let dir = Scratch::new("beside");
    let running = dir.running("");
    let script = get(&running, &format!("{ID}/app.js"));
    assert_eq!(script.body(), b"beside");
    assert_eq!(
        script.headers()[header::CONTENT_TYPE],
        "text/javascript; charset=utf-8"
    );
    // One opened as a page of its own (a link to an SVG) runs nothing.
    assert_eq!(
        script.headers()[header::CONTENT_SECURITY_POLICY],
        "default-src 'none'; style-src 'unsafe-inline'; sandbox"
    );
    assert_eq!(get(&running, &format!("{ID}/sub/look.css")).body(), b"b{}");
    for no in [
        "../outside.js",
        "..%2foutside.js",
        "%2e%2e/outside.js",
        "sub/../../outside.js",
        "sub/%2e%2e/app.js",
        "./app.js",
        "/app.js",
        "%2fetc%2fpasswd",
        ".env",
        "other.html",
        "other.HTML",
        "",
    ] {
        let answer = get(&running, &format!("{ID}/{no}"));
        assert_eq!(answer.status(), StatusCode::FORBIDDEN, "{no:?}");
        assert!(answer.body().is_empty(), "{no:?}");
    }
    let outside = percent_encode(dir.0.join("outside.js").to_str().unwrap());
    assert_eq!(
        get(&running, &format!("{ID}/{outside}")).status(),
        StatusCode::FORBIDDEN
    );
}

#[cfg(unix)]
#[test]
fn a_link_that_leads_out_of_the_folder_is_not_followed() {
    let dir = Scratch::new("link");
    std::os::unix::fs::symlink(dir.0.join("outside.js"), dir.0.join("site/door.js")).unwrap();
    let running = dir.running("");
    assert_eq!(
        get(&running, &format!("{ID}/door.js")).status(),
        StatusCode::FORBIDDEN
    );
}

#[test]
fn a_face_marxy_ships_is_served_by_name() {
    let dir = Scratch::new("font");
    let running = dir.running("");
    let face = get(&running, &format!("{ID}/.marxy-fonts/Inter.woff2"));
    assert_eq!(face.headers()[header::CONTENT_TYPE], "font/woff2");
    // The page's origin is `null`, and a font is another origin's until the answer says otherwise.
    assert_eq!(face.headers()[header::ACCESS_CONTROL_ALLOW_ORIGIN], "*");
    assert_eq!(
        get(&running, &format!("{ID}/.marxy-fonts/No.woff2")).status(),
        StatusCode::NOT_FOUND
    );
}

#[test]
fn only_a_page_that_runs_has_an_address() {
    let dir = Scratch::new("stop");
    let running = dir.running("x");
    let url = |id: &str| format!("{BASE}/{id}/page.html").parse().unwrap();
    assert!(running.has(&url(ID)));
    assert!(!running.has(&url("another")));
    assert!(!running.has(&format!("https://example.org/{ID}/").parse().unwrap()));
    assert_eq!(
        get(&running, "another/app.js").status(),
        StatusCode::NOT_FOUND
    );
    running.held(|p| p.clear());
    assert!(!running.has(&url(ID)));
    assert_eq!(
        get(&running, &format!("{ID}/app.js")).status(),
        StatusCode::NOT_FOUND
    );
}

#[test]
fn an_id_is_a_uuid_and_nothing_shorter() {
    assert!(is_id(ID));
    for no in ["", "1", "../../../../../../../../../../../etc", &ID[1..]] {
        assert!(!is_id(no), "{no}");
    }
}
