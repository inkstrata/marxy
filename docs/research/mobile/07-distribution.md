---
corpus: mobile
id: 07
slug: distribution
prefix: DST
title: Getting builds onto devices and stores
researched: 2026-12-17
confidence: medium
volatility: fast
status: active
keywords: [TestFlight, Apple Developer Program, free provisioning, Developer Mode, Xcode Cloud, GitHub Actions macOS, App Review 2.5.2, 4.2, privacy manifest, APK sideload, Android developer verification, Play closed testing, F-Droid, keystore, tauri-action]
---

# 07 · Getting builds onto devices and stores

> Question: how does a Tauri mobile build of Marxy reach the owner's own iPhone and an Android device, optionally the stores, given the only Mac is a sleeping laptop. Answer in brief: for the iPhone, pay the US$99 a year Apple Developer Program and ship through TestFlight (90-day builds, no weekly re-signing); build on the laptop on demand, and move to Xcode Cloud's 25 free hours a month if hands-off builds matter. On Android, a signed APK installed over ADB or with a one-time advanced-flow switch needs no Google account at all; sign up for the free limited-distribution account only if Android's verification applies to the owner's phone. The store rules (2.5.2, 4.2, privacy manifest) are not blockers for a real reader/editor, and a public release is optional.

## TL;DR
- Free Apple ID route works but is a treadmill: 3 apps per device, profiles expire after 7 days, rebuild and reinstall each week (DST-01). It needs a Mac present each time.
- The US$99/year program buys TestFlight (install builds on the iPhone from the TestFlight app, builds last 90 days, up to 100 internal testers) and, `[likely]`, 1-year development profiles; only the $99 is confirmed on a saved page, the 1-year profile length is not (DST-02, DST-03).
- A Mac is mandatory for iOS builds. A laptop that sleeps is fine for on-demand builds; Xcode Cloud (25 h/month included) and GitHub macOS runners ($0.062/min, about 190 minutes inside the free $12) are the hands-off options (DST-04, DST-05, DST-06). For Xcode Cloud there is no published Tauri guide, but two public repositories show it working.
- tauri-action's mobile support is "experimental"; Tauri's own docs show iOS and Android CI by calling the CLI directly, with secrets in GitHub or in local files (DST-09, DST-10).
- Review rules: 2.5.2 and 4.2 bear on a Marxy that downloads code or is a thin web wrapper; neither bites a bundled-front-end file editor. Privacy manifest with a file-timestamp reason is needed for App Store/TestFlight uploads (DST-07, DST-08).
- Android: 2026 developer verification starts 30 Sep 2026 in four countries only, ADB installs are exempt, and a free limited-distribution account (up to 50 devices) exists (DST-11, DST-12).

## Recommendation for this setup
1. **iPhone, now:** enroll in the Apple Developer Program (US$99/yr, the owner's own Apple Account). Use `tauri ios dev` over cable for the inner loop (Developer Mode on, DST-13), and `tauri ios build --export-method app-store-connect` plus `xcrun altool --upload-app` to push builds to TestFlight, so the install on the phone is a normal TestFlight app with 90-day builds (the 1-year development-profile length is `[likely]`, DST-02). Do not rely on the free Personal Team beyond a first spike: weekly expiry on a device the owner carries is a recurring chore.
2. **Where the build runs:** local on the MacBook for the first weeks (no minutes, no secrets leave the machine). When that is annoying, add an Xcode Cloud workflow (25 included hours per month; custom `ci_scripts/ci_post_clone.sh` must install Rust, Node, pnpm, targets; undocumented but shown working in public repos, DST-06) or a GitHub Actions `macos` job on a manual `workflow_dispatch` (about $0.062 per minute, DST-05). Remote Mac rental is not worth it for one owner (DST-04).
3. **Android:** emulator first (no device on record). When a phone is bought: `tauri android build --apk`, install with `adb install`, which is exempt from verification (DST-12). Keep one upload keystore (DST-10); build Android on the Windows hub or Linux CI, since it works on every runner (DST-09). Register the package name in a free limited-distribution account only if the phone's sideloading prompts require it.
4. **Stores:** skip Google Play and the App Store for now. If a public release is wanted later, iOS review is reachable (DST-07); Play needs the 12-tester/14-day closed test for a new personal account (DST-14) and F-Droid needs an all-FOSS build (DST-15).
5. **Would not:** pay for a rented Mac, run the iOS build on a self-hosted always-on Mac mini, or use free-profile re-signing tools (AltStore-style) as the primary path; the US$99 removes them all (that rests partly on the 1-year profile, which is `[likely]`, DST-02).

## Findings

### DST-01 · Free Apple ID provisioning: 3 apps, 7 days  `[confirmed]`
Apple's membership page says a Personal Team (no program membership) can "install up to 3 apps per device. Provisioning profiles that enable apps to be installed on a device will expire 7 days from issuance." It also lists up to 10 App IDs and 3 devices, each expiring after 7 days [1]. Apple's support text says you rebuild and reinstall after expiry [1][2]. Free provisioning is Xcode-only, so a Mac must be present each week. For Tauri, `APPLE_DEVELOPMENT_TEAM` (or `bundle.iOS.developmentTeam`) names the Personal Team; this came from a third-party Tauri write-up and the tauri-cli source, not Tauri's own docs [3].

### DST-02 · Paid program: US$99 per year  `[confirmed]` ($99) / `[likely]` (1-year profiles)
Apple says "The Apple Developer Program is 99 USD per membership year, or in local currency where available." [4] Tauri's iOS signing guide says signing requires enrolling and "at the time of writing costs 99$ per year" [5]. Paid-team development profiles last about a year versus 7 days `[likely]`: this is from a search-result summary of Apple help, no saved page states it, and the Apple page [1] confirms only the 7-day free figure. Renewal is yearly; a lapse stops new TestFlight/App Store uploads and, in practice, installed development builds stop launching once the profile expires `[likely]`.

### DST-03 · TestFlight internal testing is the right install path  `[confirmed]`
TestFlight accepts "internal testers (up to 100 App Store Connect users with access to your content)", and "Your build becomes unavailable for testers after 90 days." [6] Apple notes that only the first build sent to a group with external testers goes to App Review, and an owner testing alone uses an internal group, so no external review is needed for personal use `[likely]` (Apple's text ties review to external invitations [6]). Apple's own guidelines say a TestFlight beta "should be intended for public distribution and should comply with the App Review Guidelines" [7], so the build must be policy-clean even if private. Apple developer forum threads in 2026 report internal builds expiring early and installs failing; user reports, unresolved [8]. Caveat: the 90-day clock means a rebuild and upload at least quarterly, the same chore in a longer cycle.

### DST-04 · Building iOS needs a Mac; rental is poor value for one owner  `[confirmed]`
Tauri says "iOS development requires Xcode and is only available on macOS" [9]. AWS EC2 Mac instances carry a "minimum allocation period of 24 hours before you can release the Dedicated Host" [10]; so a 24-hour minimum is not a good fit for an occasional build; a July 2026 secondary summary gave a per-hour price, which I could not verify and do not rely on `[unverified]`. A laptop that sleeps is adequate for on-demand local builds: wake it, run the build, upload. Nothing else in the corpus needs it always on.

### DST-05 · GitHub Actions macOS minutes: $0.062 per minute, $12 included  `[confirmed]`
GitHub's runner pricing lists "macOS 3-core or 4-core (M1 or Intel) actions_macos $0.062" per minute [11]. Private repositories draw runner cost from included compute: GitHub Free and Free-for-organizations get "$12 USD" per month, Pro and Team "$18 USD" [12]. At $0.062 that is about 190 (Free) or 290 (Pro) macOS minutes a month, my own arithmetic `[likely]`. A cold Tauri iOS release build (Rust compile for aarch64-apple-ios, Xcode archive) plausibly takes 15 to 30 minutes, so a monthly or on-demand TestFlight job fits; a build on every push does not. Public repositories are free [12]. An older GitHub page still shows $0.08; the pricing reference is the newer one [11] `[likely]`.

### DST-06 · Xcode Cloud: 25 compute hours per month included  `[confirmed]` (hours) / `[absence]` (no published Tauri guide)
"As of January 2024, all Apple Developer Program memberships will include 25 compute hours per month on Xcode Cloud as a standard, with no additional cost." [13] Xcode Cloud runs `ci_scripts/ci_post_clone.sh` hooks from the repo root, which would install Rust and Node because the image does not ship them `[likely]`. I found no published guide for a Tauri iOS build on Xcode Cloud `[absence]`, but two public repositories show Xcode Cloud archiving a committed Tauri `gen/apple` project: github.com/phillipchan1/nuvo pull 88 ("Commit the iOS Xcode project for Xcode Cloud TestFlight") and github.com/phillipchan1/dayspring pull 171 ("Add Xcode Cloud ci_scripts for the iOS TestFlight archive") (GitHub search, found by the verifier, pages not saved `[likely]`). So: undocumented, but shown working in public repos; a spike would still be needed for Marxy's crates. Xcode Cloud also needs the generated Xcode project (`src-tauri/gen/apple`) committed or regenerated by script.


**Searched:** web for "Tauri iOS xcode cloud ci_post_clone"; tauri-cli docs.rs source; Tauri distribute pages; GitHub issue and pull-request search "tauri xcode cloud ios".

### DST-07 · App Review rules that touch Marxy  `[confirmed]`
- 2.5.2: apps may not "download, install, or execute code which introduces or changes features or functionality of the app" [7]. Marxy must bundle its front end and not load updated JavaScript from a server; that is its natural shape (the Tauri bundle). The Mermaid, Shiki and KaTeX libraries are bundled, not fetched.
- 4.2: "Your app should include features, content, and UI that elevate it beyond a repackaged website." [7] A Markdown editor with native file access, search and viewers for dozens of formats is not a wrapper; the risk rises if the phone build is only the desktop UI squeezed in.
- 2.5.6: "Apps that browse the web must use the appropriate WebKit framework and WebKit JavaScript." with an entitlement route for alternative engines "for the EU and Japan" [7]. Marxy does not browse the web (no network, remote images only on approval), and Tauri uses WKWebView, so it complies.
- 2.5.15: "Apps that enable users to view and select files should include items from the Files app and the user's iCloud documents." [7] This supports document-picker access (see vector 02).

### DST-08 · Privacy manifest and required-reason APIs  `[likely]`
Apple requires a privacy manifest (`PrivacyInfo.xcprivacy`) and declared reasons for use of required-reason APIs, file timestamps among them [14][15]. A Rust file reader that calls `stat`/`metadata` for modified times (as Marxy's `stat` and `watch` do) triggers the file-timestamp category; third-party reports show the fix is a `NSPrivacyAccessedAPICategoryFileTimestamp` entry with a reason code such as `C617.1` (inside the app container) or `3B52.1` (user-chosen files) `[unverified]`, which depends on where the files live. A document app that stats user-picked files likely needs the user-granted-files reason, not the container one. Tauri's generated Xcode project may not ship a manifest; add one under `src-tauri/gen/apple` and check crates (e.g. `std::fs`, `rusqlite`'s file access) against the missing-API warnings in the upload email. TestFlight uploads get the same ITMS-91053 warning emails as store uploads `[likely]`.

### DST-09 · tauri-action mobile is experimental; call the CLI  `[confirmed]`
The tauri-action README says "The action's iOS and Android support is considered experimental" and that its `mobile` input can be set to `android` (any runner) or `ios` (macOS only) [16]. Tauri's own docs run `tauri ios build --export-method app-store-connect` then `xcrun altool --upload-app` with an App Store Connect API key [17], and `tauri android build --aab` for Google Play [18]. Recommendation: write the mobile jobs as plain CLI steps; use tauri-action only if desktop and mobile releases are to be joined.

### DST-10 · Signing material and where secrets live  `[confirmed]`
iOS manual signing takes "IOS_CERTIFICATE: base64 representation of the certificate exported from the Keychain", plus `IOS_CERTIFICATE_PASSWORD` and `IOS_MOBILE_PROVISION` [5]; automatic signing via Xcode is "the most convenient way" locally [5]. Android needs a Java keystore generated with keytool, a `keystore.properties` in `src-tauri/gen/android`, and in CI the keystore "was exported to base64 with base64 -i /path/to/keystore.jks and set as the ANDROID_KEY_BASE64 secret" [19]. Rules for this setup: the cert, profile, App Store Connect API key (`.p8`) and Android keystore live in GitHub Actions secrets for a CI job, or in the macOS Keychain and a gitignored file for local builds; the owner's rule is no secrets in the repo or on a command line. Back up the Android upload keystore in the password manager (Bitwarden): losing it blocks future updates on a sideloaded APK, because the signature must match.

### DST-11 · Android developer verification: dates and scope  `[confirmed]`
Android's page says protections start on 30 September 2026 in Brazil, Indonesia, Singapore and Thailand on certified Android 8+ devices, expanding globally in 2027 [20]. The limited-distribution guide says "Android developer verification protections take effect in Brazil, Indonesia, Singapore and Thailand on September 30." and that unregistered package names "will no longer be installable on certified Android devices in those regions" [21]. For a Marxy used by one owner outside those regions the 2026 effect is nil, but the 2027 global expansion would affect a self-built APK installed on a certified phone unless the package is registered or installed via ADB or the advanced flow `[likely]`.

### DST-12 · Sideload paths survive: ADB, advanced flow, free limited account  `[confirmed]`
Google's FAQ: "Apps installed using ADB won't require verification." [22] The advanced flow needs developer mode, a restart, "a one-time, one-day wait", then biometrics or PIN, with unverified installs enabled for 7 days or indefinitely [23]. A limited distribution account "is free", registers apps and shares them with "up to 50 devices", with no government ID [21]; the earlier March post said 20 devices, the November 2026 FAQ says 50 [22][23]. The FAQ says it is waiving the fee for developers who qualify for a limited distribution account [22]; the fee amount, $25, is `[likely]` (see DST-14). Registering a Marxy package name would also keep the Play route open.

### DST-13 · iOS 26 Developer Mode  `[confirmed]`
Apple: "In the Privacy & Security settings on the device, turn on the Developer Mode switch under Security", then Restart; "Developer Mode only appears in Settings if you initiate pairing or if you previously paired the device to a Mac." [24] It "doesn't affect ordinary installation techniques, such as ... participating in a TestFlight team" [24], so a TestFlight install needs no Developer Mode; only cable installs from Xcode or `tauri ios dev` do. Some iOS 26 users report the toggle missing until a pairing attempt (forum posts, `[likely]`).

### DST-14 · Google Play: account and closed-test gate  `[confirmed]`
Play's help page: personal accounts created after November 13, 2023 "must run a closed test for their app with a minimum of 12 testers who have been opted in continuously for at least 14 days" before applying for production [25]. The Play registration fee is $25 `[likely]`: it is only inferred from a passing comparison in Google's FAQ [22], and I have not saved a Play Console help page that states it. New apps and updates must target Android 16 (API 36) from 31 August 2026, extendable to 1 November 2026 `[likely]` (Play help summary; not saved). Internal-testing tracks on Play need no 12-tester gate and could carry private builds, but need the same account (the $25 fee being `[likely]`).

### DST-15 · F-Droid is possible only for a fully FOSS build  `[confirmed]`
F-Droid says "All applications in the repository must be Free, Libre and Open Source Software" and forbids proprietary toolchains and tracking libraries [26]. Marxy's licence, and whether its repository is public, decide this; the hub's private Git setup suggests it is not an immediate option `[unverified]`. A private F-Droid repo or self-hosted APK feed is an alternative.

### DST-16 · Ongoing cost and maintenance  `[likely]`
Fixed: US$99/year Apple; optionally $25 once for Android (`[likely]`). Per cycle: TestFlight builds expire at 90 days; since 28 April 2026 App Store Connect uploads must use Xcode 26 and the iOS 26 SDK (Apple news summary), so Xcode and macOS updates on the laptop are on the critical path `[likely]`. Android adds an annual target-API bump (the Play deadline falls each 31 August) and, from 2027, verification. Tauri CLI, Gradle and NDK versions drift independently of the desktop app; a monthly "does the mobile build still run" job is the cheapest guard.

## Options compared
| Option | Fit | Cost | Risk | Verdict |
|---|---|---|---|---|
| iPhone: free Apple ID via Xcode | Spike only | $0 | 7-day expiry, 3 apps, Mac needed weekly | Spike only |
| iPhone: paid program + TestFlight | Best for own device | $99/yr | 90-day rebuild | Recommended |
| iPhone: ad hoc / dev profile (paid) | Cable or Apple Configurator installs | $99/yr | UDID registration, Developer Mode | Fallback |
| iOS build on the MacBook | Fits on-demand | $0 | Laptop asleep or away | Start here |
| Xcode Cloud | Hands-off | 25 h/mo included | No Tauri guide; script setup | Spike later |
| GitHub macOS runner | Hands-off | $0.062/min, about 190 min free | Slow cold builds; secrets in GitHub | Option, manual trigger |
| Rented Mac (EC2, others) | Overkill | 24 h minimum allocation; price not verified | Setup each time | No |
| Android APK + ADB | Best for own device | $0 | Need device or emulator | Recommended |
| Android limited account | Safety net | Free, 50 devices | Policy may change | Register if needed |
| Google Play | Public release | $25 (`[likely]`) + 12 testers x 14 days | Process, target-API treadmill | Later, optional |
| F-Droid | FOSS release | $0 | Build must be fully FOSS | Only if public FOSS |

## Open questions
- Does Tauri's generated iOS project ship a privacy manifest, and which reason codes does the Rust `std::fs` path need? Check with a real upload (TestFlight emails the warnings).
- Does an Xcode Cloud workflow complete a Tauri iOS build inside 25 hours a month? No published example found.
- Does the owner's Android phone, when bought, fall under verification before 2027? Depends on region and Google's expansion.
- Exact Apple profile validity for the paid tier was not read on a primary page in this session.
- Android target API: Play help page not saved; re-read before any Play release.

## Cross-links
- Vector 01 (Tauri mobile): maturity of `tauri ios build`/`android build`, plugin support, the generated `gen/apple` project.
- Vector 02 (iOS files): 2.5.15 and the privacy manifest's file-timestamp reason depend on picked versus container files.
- Vector 05 (Rust on mobile): the privacy manifest must cover crates that call file metadata (`notify`, `rusqlite`).
- Vector 08 (alternatives): a PWA or Capacitor avoids the Mac-for-build problem only partly; Capacitor still needs Xcode.

## Sources
1. Compare memberships, Apple Developer — https://developer.apple.com/support/compare-memberships/ (accessed 2026-12-17) — "install up to 3 apps per device", 7 days.
2. Provisioning profile updates, Apple Developer Account Help — https://developer.apple.com/help/account/manage-provisioning-profiles/provisioning-profile-updates/ (accessed 2026-12-17) — offline profiles; PPQ.
3. Free-team signing for Tauri iOS, a third-party write-up (page could not be fetched; read via search summary) and tauri-cli source on docs.rs — https://takazudo-zudo-tauri.pages.dev/pj/zudo-tauri/docs/mobile/ios-signing-free-team (accessed 2026-12-17) — `developmentTeam`; `[likely]`.
4. What is included in membership, Apple Developer — https://developer.apple.com/programs/whats-included/ (accessed 2026-12-17) — "99 USD per membership year".
5. iOS Code Signing, Tauri v2 docs — https://v2.tauri.app/distribute/sign/ios/ (accessed 2026-12-17) — 99$ per year; IOS_CERTIFICATE, IOS_MOBILE_PROVISION.
6. TestFlight overview, App Store Connect Help — https://developer.apple.com/help/app-store-connect/test-a-beta-version/testflight-overview (accessed 2026-12-17) — 100 internal testers, 90 days.
7. App Review Guidelines, Apple — https://developer.apple.com/app-store/review/guidelines/ (accessed 2026-12-17) — 2.5.2, 2.5.6, 2.5.15, 4.2, TestFlight.
8. Apple Developer Forums, TestFlight builds expiring early, thread 813703 — https://developer.apple.com/forums/thread/813703 (accessed 2026-12-17; read via search summary) — user reports.
9. Prerequisites, Tauri v2 docs — https://v2.tauri.app/start/prerequisites/ (accessed 2026-12-17) — "only available on macOS".
10. Amazon EC2 Mac instances, AWS docs — https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/ec2-mac-instances.html (accessed 2026-12-17) — 24-hour minimum.
11. Actions runner pricing, GitHub Docs — https://docs.github.com/en/billing/reference/actions-runner-pricing (accessed 2026-12-17) — macOS $0.062.
12. How use of GitHub Actions is measured, GitHub Docs — https://docs.github.com/en/billing/concepts/product-billing/github-actions (accessed 2026-12-17) — $12 / $18 included.
13. 25 hours of Xcode Cloud now included, Apple Developer News — https://developer.apple.com/news?id=ik9z4ll6 (accessed 2026-12-17) — 25 compute hours.
14. Adding a privacy manifest, Apple documentation — https://developer.apple.com/documentation/bundleresources/adding-a-privacy-manifest-to-your-app-or-third-party-sdk.md (accessed 2026-12-17) — manifest required.
15. Describing use of required reason API, Apple documentation — https://developer.apple.com/documentation/bundleresources/describing-use-of-required-reason-api.md (accessed 2026-12-17) — required-reason declarations.
16. tauri-action README, GitHub — https://github.com/tauri-apps/tauri-action (accessed 2026-12-17) — "experimental" mobile.
17. Distribute to the App Store, Tauri v2 docs — https://v2.tauri.app/distribute/app-store/ (accessed 2026-12-17) — export-method, altool.
18. Distribute to Google Play, Tauri v2 docs — https://v2.tauri.app/distribute/google-play/ (accessed 2026-12-17) — `--aab`.
19. Android Code Signing, Tauri v2 docs — https://v2.tauri.app/distribute/sign/android/ (accessed 2026-12-17) — keystore, ANDROID_KEY_BASE64.
20. Android developer verification, developer.android.com — https://developer.android.com/developer-verification?hl=en (accessed 2026-12-17) — "Effective September 30, 2026"; English copy, re-saved after the first copy came back in Russian.
21. Limited distribution accounts, developer.android.com — https://developer.android.com/developer-verification/guides/limited-distribution.md.txt (accessed 2026-12-17) — free, 50 devices.
22. Verification FAQ, developer.android.com — https://developer.android.com/developer-verification/guides/faq.md.txt (accessed 2026-12-17) — ADB exempt; fee waived for limited accounts.
23. Android developer verification: Balancing openness and choice with safety, Android Developers Blog, 19 March 2026 — https://android-developers.googleblog.com/2026/03/android-developer-verification.html (accessed 2026-12-17) — advanced flow.
24. Enabling Developer Mode on a device, Apple documentation — https://developer.apple.com/documentation/xcode/enabling-developer-mode-on-a-device.md (accessed 2026-12-17) — Developer Mode.
25. Google Play app testing requirements, Play Console Help — https://support.google.com/googleplay/android-developer/answer/14151465 (accessed 2026-12-17) — 12 testers, 14 days.
26. F-Droid Inclusion Policy — https://f-droid.org/docs/Inclusion_Policy/ (accessed 2026-12-17) — FLOSS only.
