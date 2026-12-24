---
paths:
  - "packages/core/**/*.ts"
---

# Core (`packages/core`)

- No DOM globals and no Node built-ins: core runs in the webview, in workers and in Node tests alike.
- `splice` in `src/buffer/` is the only thing that makes new bytes, and every rendered element carries the
  range it came from (`data-marxy-s`, `data-marxy-e`).
- Markdown is parsed here and nowhere else, and HTML is sanitised here (`src/sanitize/`, which the owner
  approves).
- Every loop over a file's bytes, lines, nodes, entries or nesting takes its limit from `budget()`
  (`src/util/budget.ts`). A binary reader states its limits as `Limits` and its failures as `Fault` values.
  Prove a limit with a hostile input, as `src/util/hostile-input.test.ts` does.
- A kind is told from shape (`src/kind/detect.ts`). Who or what wrote a file is never a signal.
- A new file type is one entry in the registry and one in `src/kind/words.ts`
  ([file-kinds.md](../../docs/file-kinds.md#adding-a-file-type)). When it changes the goldens, run
  `pnpm gate:golden`.
- What the app needs is exported from `src/index.ts`.
