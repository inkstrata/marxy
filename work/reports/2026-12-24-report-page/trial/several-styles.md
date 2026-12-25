# Ids in several styles

A page in the shape of a report, with `src/a.ts`, `src/b.ts:12`, `docs/c.md` and `pnpm check` named in it.

## With a separator

- Q-06 · How should parsing be made incremental, and which inputs make it slow enough to see?
- Q-07 · Is a second store needed at all, or is `packages/core/src/buffer/buffer.ts` already enough?

## With a colon, a code span, a strong id

- B5: The weight is in the breadth of formats, not in the reader.
- `B12`: A held key opens the same file eleven times over.
- **B140** Two panes on one file disagree after a save.

## One finding with a tag

- **SEC-01 [BLOCKER] A page can read a file beside it.** The guard is asked once and its answer kept.

## One id and no tag, and words that only look like ids

- F3 is the key that opens it.

- UTF-8 is read as it stands.
- A byte order mark is kept.
- Line endings are never changed.

## A table with the tag first, and one of figures

| ID | Severity | Dates | Finding | Where |
| --- | --- | --- | --- | --- |
| WEB-01 | [BLOCKER] | 3 to 5 Dec | The first screen waits for a font that is never on the page, so nothing is painted for a second | `packages/theme/src/font-faces.ts:120-164` |
| WEB-02 | [SHOULD] | 5 Dec | A held key opens the same file eleven times over and leaves eleven watchers behind it | `apps/desktop/src/document/open.ts:47` |

| ID | Runs | Median | p95 | Worst |
| --- | --- | --- | --- | --- |
| WEB-01 | 40 | 212 ms | 340 ms | 1,204 ms |
| WEB-02 | 40 | 18 ms | 22 ms | 61 ms |
