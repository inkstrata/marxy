---
format: corpus/1
title: Marxy on iOS and Android
kind: corpus
audience: agents
status: active
created: 2026-12-17
question: What would it take to run Marxy on iOS and Android — which route, what breaks, what the platforms forbid, how builds reach the devices — and what should the first step be?
synthesis: mobile-synthesis.md
requested_works: []
---

# Marxy on iOS and Android

Research into taking Marxy, a Tauri 2 desktop reader and editor, to iPhone, iPad and Android: the Tauri mobile
targets, each platform's file model, the mobile webviews, the Rust shell's crates, touch and keyboard design,
distribution, and the alternatives to Tauri. Eight vectors, researched in parallel by a fleet on 2026-12-17.

**Start with [the synthesis](mobile-synthesis.md).** Then the chapters, in order:

| NN | Chapter | Prefix |
|---|---|---|
| 01 | [Tauri 2 on iOS and Android](01-tauri-mobile.md) | TAU |
| 02 | [Files on iOS](02-ios-files.md) | IOF |
| 03 | [Files on Android](03-android-files.md) | ANF |
| 04 | [Mobile webviews](04-mobile-webviews.md) | WVW |
| 05 | [The Rust shell on mobile](05-rust-on-mobile.md) | RST |
| 06 | [Touch, keyboards and small screens](06-touch-ux.md) | UXM |
| 07 | [Getting builds onto devices](07-distribution.md) | DST |
| 08 | [Alternatives to Tauri mobile](08-alternatives.md) | ALT |

Researched under [`BRIEF.md`](BRIEF.md); each chapter was checked against its saved sources by a separate verifier
(`verify/`), and the quoted pages are kept in `sources/`. Changes since: [`CHANGELOG.md`](CHANGELOG.md).
Related: [architecture](../../architecture.md), [the desktop shell](../../desktop-shell.md),
[Large files in a desktop reader](../large-files/README.md).
