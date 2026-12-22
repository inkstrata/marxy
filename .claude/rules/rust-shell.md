---
paths:
  - "apps/desktop/src-tauri/**"
---

# The Rust shell (`apps/desktop/src-tauri`)

- A new command goes in three places: `build.rs`, `generate_handler!` in `main.rs`, and
  `capabilities/main.json`. The last waits for the owner.
- A path is judged by `scope::check` with a `Need` before anything is read or written, and what a document loads
  by `scope::served`.
- Errors are `ShellError` (`src/error.rs`). Writes go through `src/atomic_write.rs`.
- The only network code is `src/remote.rs`: an image the reader allowed. A program is started with an argument
  vector, never a shell line, and `git` only as `src/history/` starts it.
- `cfg(windows)`, `cfg(unix)` and `cfg(target_os)` belong in small platform functions, not inline in logic.
- An archive reader exists here and in TypeScript, for archives inside archives. A fix to one goes into the
  other in the same change; their shared fixtures hold them equal.
- Run `cargo test` and `pnpm lint:rust`. Changes to files, saving, the window or the frame also need
  `check:tauri` on Windows. If you are not on Windows, say in the pull request that it was not run.
