//! The way into the window for `check:tauri` on macOS, where the system has no driver for a WKWebView inside an app: what
//! `scripts/window-mac.mjs` writes to the app's standard input is asked of the window, and answered on standard output.
//!
//! This is a door, so no reader's Marxy has it: it is compiled only with the cargo feature `window-check`, which nothing
//! turns on but that script's own build, and with that feature a release does not compile (main.rs). The page is given
//! nothing new to call.
//!
//! One request a line, as JSON with an `id`: `eval` (a script whose value is text), `key` (a key pressed), `close` (the
//! window's close button) or `front` (the app brought to the front, and whether its window has
//! the keyboard yet). One answer a line: `CHECK <id> <JSON>`.

use objc2::rc::Retained;
use objc2::MainThreadMarker;
use objc2_app_kit::{NSApplication, NSEvent, NSEventModifierFlags, NSEventType, NSWindow};
use objc2_foundation::{NSPoint, NSProcessInfo, NSString};
use serde::Deserialize;
use std::io::{BufRead, Write};
use tauri::{AppHandle, Manager};

#[derive(Deserialize)]
#[serde(rename_all = "lowercase")]
enum Ask {
    Eval(String),
    Key(Key),
    Close,
    Front,
}

#[derive(Deserialize)]
struct Request {
    id: u64,
    ask: Ask,
}

/// A key as the keyboard sends it: its place (`kVK_…`) and the text it makes.
#[derive(Deserialize)]
struct Key {
    code: u16,
    text: String,
    command: bool,
    shift: bool,
    option: bool,
}

/// Answers whoever holds the app's standard input, until it closes.
pub fn listen(app: AppHandle) {
    std::thread::spawn(move || {
        for line in std::io::stdin().lock().lines().map_while(Result::ok) {
            match serde_json::from_str::<Request>(&line) {
                Ok(request) => answer(&app, request),
                Err(e) => eprintln!("marxy: window-check could not read a request: {e}"),
            }
        }
    });
}

fn say(id: u64, value: &str) {
    let mut out = std::io::stdout().lock();
    let _ = writeln!(out, "CHECK {id} {value}");
    let _ = out.flush();
}

fn answer(app: &AppHandle, Request { id, ask }: Request) {
    let done = move |said: Result<(), String>| {
        say(id, &serde_json::json!(said.err()).to_string());
    };
    let Some(main) = app.get_webview_window("main") else {
        return done(Err("the app has no window".into()));
    };
    let asked = match ask {
        Ask::Eval(script) => main.eval_with_callback(script, move |value| say(id, &value)),
        Ask::Key(key) => app.run_on_main_thread(move || done(press(&key))),
        Ask::Close => app
            .run_on_main_thread(move || done(key_window().map(|window| window.performClose(None)))),
        Ask::Front => main
            .set_focus()
            .and_then(|()| app.run_on_main_thread(move || done(key_window().map(|_| ())))),
    };
    if let Err(e) = asked {
        done(Err(e.to_string()));
    }
}

fn application() -> Retained<NSApplication> {
    NSApplication::sharedApplication(
        MainThreadMarker::new().expect("window-check asks on the main thread"),
    )
}

/// The window that has the keyboard. One that does not have it is said, never pressed keys into.
fn key_window() -> Result<Retained<NSWindow>, String> {
    let app = application();
    app.keyWindow().ok_or_else(|| {
        format!(
            "no window has the keyboard (the app is active: {})",
            app.isActive()
        )
    })
}

/// Put in the app's own queue, where the window server puts a key, so the menus and the window's view both have it.
fn press(key: &Key) -> Result<(), String> {
    let window = key_window()?;
    let text = NSString::from_str(&key.text);
    let mut flags = NSEventModifierFlags::empty();
    flags.set(NSEventModifierFlags::Command, key.command);
    flags.set(NSEventModifierFlags::Shift, key.shift);
    flags.set(NSEventModifierFlags::Option, key.option);
    for kind in [NSEventType::KeyDown, NSEventType::KeyUp] {
        let event = NSEvent::keyEventWithType_location_modifierFlags_timestamp_windowNumber_context_characters_charactersIgnoringModifiers_isARepeat_keyCode(
            kind,
            NSPoint::new(0.0, 0.0),
            flags,
            NSProcessInfo::processInfo().systemUptime(),
            window.windowNumber(),
            None,
            &text,
            &text,
            false,
            key.code,
        )
        .ok_or("AppKit made no key event")?;
        application().postEvent_atStart(&event, false);
    }
    Ok(())
}
