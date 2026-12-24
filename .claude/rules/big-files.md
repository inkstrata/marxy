---
paths:
  - "apps/desktop/src/**/*.ts"
  - "packages/core/src/**/*.ts"
  - "packages/typeset/src/**/*.ts"
---

# Files of 1 to 5 MB are ordinary

Most of Marxy's freezes came from code that was instant on a 30 KB fixture. The rules and the size limits are in
`docs/big-files.md`.

Before writing a loop, a pass or a listener, name what it walks. If that is the file or the page, it may not
run on a key, a scroll, a hover or a panel opening.

- **Reuse what the store holds:** the bytes, the text and offsets, the parse, the reading, the line index
  (`packages/core/src/reading/lines.ts`). Never parse, decode or split the whole file again for a feature.
- **Whole-file work runs once per version of the bytes,** in slices that yield (`yieldToMain`) or in a worker,
  and stops when the bytes change.
- **Never in a loop:** a DOM query, a layout read, `shift`, `unshift`, `concat`, a sort. Never at all: an array
  spread into call arguments, a whole-text `split('\n')`, the reader's own pattern run unbounded on the main
  thread.
- **Read, then write.** Geometry comes from one read a frame. A layout read between writes lays out the whole
  page again.
- **A cap says so** in the reader's words.
- `node scripts/check-scale.mjs <file>` finds the shapes. One that is truly bounded says why on its line:
  `// scale: <what keeps it small>`. If you cannot name the bound, change the code.

Prove it: a growth case in `packages/core/src/scale.test.ts` for a function that takes a whole document, or a
probe at 1 MB and 4 MB with `scripts/measure-scale.mjs --kinds <kinds> --sizes 1m,4m`. More than about 2.5 times
per doubling is a defect. Put the numbers in the pull request.
