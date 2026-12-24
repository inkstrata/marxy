# What the research asked for and what was built

Notes from a read-only survey of main at 801e18c7, 18 Dec 2026. The report above this folder cites them.

**Method.** I read the chapter files, the README and `coverage.json`, grepped the code, and read `work/todo.md` (285 lines) by grep only. I did not check `work/runs/`. No file was edited.

**Tracker finding.** `work/todo.md` has no row for any `reader-artifacts` proposal or typography-spec line. Its rows are bug-hunt rows, L (scale), Q, F, R and W. Everything in `reader-artifacts` was filed on an older board as MARXY-230 to 240 [read, `docs/research/reader-artifacts/coverage.json`] and is not in the tracker.

**Collections [read].**
- `audit-2026-10`: Oct 2026 audit of the code, the orchestrator and three feature directions.
- `large-files`: how a webview reader handles 1-50 MB text.
- `windowed-pages`: Markdown pages windowed by design.
- `mobile`: iOS and Android route. README status is `active`, `audience: agents`, synthesis `mobile-synthesis.md`. The owner deferred the build.
- `reader-artifacts`: non-prose presentation.
- `reader-typography`: the typography authority, with a `12-conformance.md` dated 2026-10-07.

## A) Proposals

- **P01** reports what the sanitiser removes, and shows unknown tags in instruction files. Partly. `packages/core/src/sanitize/sanitize-html.ts:92-129` collects `removed`, but I did not find it shown to the reader [inferred]. Filed on the old board as MARXY-233/238. No tracker row. Likely **ORPHAN**.
- **P02** reserved ids. Partly. `packages/core/src/sanitize/policy.ts:289` and `sanitize-html.ts:407` refuse the `marxy-` prefix. I did not check the public-provenance bypass the proposal measured [inferred]. No row.
- **P03** inert layout HTML and `<details>` in the default policy. Not started. `packages/core/src/sanitize/policy.test.ts:12-16` shows `<details>` is transparent under DEFAULT and works only under WIDE [read]. **ORPHAN**.
- **P04** `source` on `OperationInput`. Not as proposed. The contract (`packages/core/src/contracts/operation.ts`) has `document` (which holds `src`) and no `source` [read]. Deferred v1.1 in `coverage.json`. **ORPHAN**.
- **P05** lenses outside operations. Done in practice. Depths and lenses exist (`apps/desktop/src/commands/depths.ts`, `docs/using-marxy.md:114`). The ADR text is unverified.
- **P06** exact copy of code. Partly. `packages/core/src/operations/copy-command.ts` and `copy-source.ts` exist, and `packages/core/src/render/typography.ts:134` skips code-like tags when smartening [read]. The trailing-newline and drag-span parts are unverified.
- **P07** diff tokens. Implemented. `.marxy-diff-add/del` at `packages/theme/src/base.css:709-710`, and the K-09 diff reader (commit 80ff669c).
- **P08** front-matter head. Implemented. `packages/core/src/render/frontmatter.ts`, `renderFrontmatterHead` wired in `render-html.ts:14`.
- **P09** stable anchors. Not started. `packages/core/src/position/byte-model.ts` anchors are a different thing [read]. Deferred v1.1. **ORPHAN**.
- **P10** derived transcript. Implemented. `packages/core/src/derive/jsonl-transcript.ts` and `transcript-html.ts`; the proposal header cites ADR-0061.
- **P11** wrap exception for diffs and logs. Declined (ADR-0036 clause 10, per `coverage.json`).
- **P12** registry names and the concatenation evasion. Implemented. `scripts/check-registry.test.mjs:96` and `:292` flag concatenated names.
- **P13** grammars. Implemented. `packages/core/src/highlight/grammar-loaders.generated.ts` has `jsonl` and `shellsession`; `grammar.ts:37` handles `log`.
- **P14** accessibility rules and gates. Mostly done. `packages/theme/src/base.css` has `prefers-reduced-motion` (304), `forced-colors` (1390) and `prefers-contrast` (1409). `scripts/gate-contrast.mjs` exists, and the aesthetics gate has a 320 px pass and a WCAG 1.4.12 pass (`scripts/gate-aesthetics.mjs:459`). Whether the contrast gate samples every pair is unverified. No row.
- **P15** heading ids and links. Implemented. `packages/core/src/render/heading-ids.ts`; `apps/desktop/src/shell/tauri.ts:873` implements `openExternal`.
- **P16** diagram licence. Declined (ADR-0036 clause 11). The code differs from that decision: `apps/desktop/src/render/diagram.ts` draws mermaid fences as static SVG from `vendor/md-mermaid.js`, with no library [read]. The research position is stale.
- **P17** CSP gate. Partly. `scripts/check-csp.mjs` parses the shipped CSP. A command-surface gate and manifest, and path root-checks, are not seen. No row.

## B) Typography spec
The spec has no numbered requirements, so I counted table rows: about 25 across defaults, coupling rules and verification. About 13 are applied: face, size, measure, line height, ragged with TeX-style hyphenation, themes, dark weight, contrast gate, code, measure gate, 320 px reflow, hanging punctuation, and a grid with tabular figures. `12-conformance.md` (Oct 7) is dated; the items below are from the README, the code and `docs/themes-and-type.md`.

- **Hyphenation languages.** English only (`packages/typeset/src/hyphenate.ts` allows en-us and en-gb). `apps/desktop/index.html` has `lang="en"`. The typesetter does read an element's `lang` (`packages/typeset/src/index.ts:636`). Untagged German or French gets English patterns. Conformance cites L-08.2 for tagging, but no tracker row exists. **ORPHAN**.
- **Justification.** Partly. It exists as a look setting (`docs/themes-and-type.md:78`), for prose of at least 45 characters. The typesetter does not do it, and the README row says "not wired". Not an orphan, but the docs disagree.
- **Widows/orphans.** I found no handling in `packages/typeset` or `base.css`. The spec only asks for pagination, so low value in a scroller. **ORPHAN**, low.
- **Small caps.** Not found in the theme. The spec says to probe the font features. **ORPHAN**.
- **Old-style figures.** Done per look (`packages/theme/src/look.ts:927`, `--marxy-figures`, Book look).
- **Tables.** Tabular figures and a scroll container are applied (`base.css:85`, `:968`; conformance).
- **CJK leading and per-script factors.** Open. Floor 1.5 is met, factor 1.17 is not (conformance L-08.1, no tracker row). Indic and Thai factors are "not v1". **ORPHAN**.
- **RTL.** Partly. Headings use `:dir(rtl)` (`base.css:488`), and body `dir` is unverified [inferred].
- **Fallback font sizing for non-Latin scripts.** Open ("not v1").
- **Baseline grid, hanging punctuation.** Applied (`packages/typeset/src/grid.ts`, `hang.ts`).
- **Dark-mode contrast.** Gated (`gate-contrast`).
- **Print.** Open. Tracker row L34, with the fix in L23.
- **Margin notes, reader spacing controls.** Open. Endnotes today. The README says spacing controls are open, but the Studio exposes leading and measure [inferred].
- **Math scroll with a tab stop.** Open (conformance L-08.3).
- **200% text gate.** Not gated (L-02 in conformance).
- **Wide blocks, list markers at narrow widths, notices.** Conformance H1/H3/H6: open, all L-03/04/05. Whether they landed is unverified.
- **Sans offered (Atkinson).** Possibly the Hyperlegible look [inferred].

## C) Decisions
Large-files:
- **D-01** windowed pages. In tracker, L23 and E22. The core model and adapter are done; the policy is open.
- **D-02** scale decided once at open. Partly. Scale class built (L21); `apps/desktop/src/document/store.ts` references it.
- **D-03** parse in a worker. Partly. `apps/desktop/src/document/parse-worker.ts` exists; L24 is open.
- **D-04** typeset by distance. Partly. `typesetThrough` exists; L22 left.
- **D-05** one scheduler. Done. `packages/typeset/src/scheduler.ts`.
- **D-06** search over the model. L33 partly.
- **D-07** lazy and bounded derived copies. L26, partly done.
- **D-08** viewers draw a window. Q7 and L25; JSON done.
- **D-09** guardrails. Done: `scripts/check-scale.mjs`, L28.

Windowed-pages:
- **D-01** tier 1 dropped. Done.
- **D-02** node budget 10,000. L23 and W12.
- **D-03** geometry table. Done: E22, `apps/desktop/src/view/mounted-set.ts`.
- **D-04** build order. L23 and E22.
- **D-05** whole-page fixes parked, splice kept. L10.
- **D-06** one path with budget forced to 0. L23; `apps/desktop/test/progressive.test.mjs` and `tab-grid.test.mjs` mention a budget.
- **D-07** costs and print. L34.
- **Screen-reader checks.** W10.

## D) Code quality
- **Landed:** Q1 and Q9. Both are absent from the tracker, and their code is unchecked.
- **Open, with rows:**
  - Q2: one key router. 53 listeners.
  - Q3: layering cycle, 202 `appHandle()` calls.
  - Q4: core `exports` map. 489 deep imports.
  - Q5: about 140 timer waits in 60 files remain.
  - Q6: split `createRenderedView`, typeset `attach()` and other long functions.
  - Q7: one windowed-row engine.
  - Q8: shared pieces, partly landed.

Reach-beyond-desktop (Nov 23): the report found the shell interface already allows a web build. Spike S17 (File System Access shell) is in the tracker; the web and extension build is unclaimed. Indigo (Nov 28): `packages/theme/src/looks/indigo.ts` exists and is a listed dark look.

## E) Orphans, ranked by reader value
1. P03, `<details>` and README `align` and sizes dropped by default. `docs/research/reader-artifacts/proposals/P03-inert-layout-html-in-the-default-policy.md`.
2. Hyphenation and language tagging for non-English text, so German and French are not hyphenated with English rules. `docs/research/reader-typography/12-conformance.md` L-08.2.
3. CJK leading factor 1.17. `docs/research/reader-typography/10-spec.md#overrides-by-script`.
4. P09, anchors that survive regeneration. `docs/research/reader-artifacts/proposals/P09-stable-anchors.md`.
5. P04 plus the v1.1 operations: copy with reference and copy diff sides. `docs/research/reader-artifacts/coverage.json`.
6. The reveal-hidden lens and a removal notice (P01). `docs/research/reader-artifacts/proposals/P01-hidden-content-is-reported.md`.
7. Math scroll container with a keyboard stop. `12-conformance.md` L-08.3.
8. 200% text gate. `12-conformance.md`, L-02.
9. Changed since last read. `coverage.json` bundle `v1.1-provenance`.
10. Small caps, and font-feature probes. `10-spec.md#verification`.
11. Notes as pop-ups or margin notes. `10-spec.md`, "Notes".
12. P17 command-surface gate. `docs/research/reader-artifacts/proposals/P17-shipped-app-security-gate.md`.
13. Reconcile P16's declined status with `diagram.ts`, which already draws mermaid.

## F) Accessibility
- **Promised:** WCAG contrast floors (`docs/themes-and-type.md:89`, `docs/testing.md:290`), More contrast and forced-colors CSS, and a screen-reader model for panels (`docs/using-marxy.md:276`). Core `docs/` does not name VoiceOver or Narrator.
- **Tested:** `scripts/gate-contrast.mjs`; the WCAG 1.4.12 pass and 320 px reflow in `gate-aesthetics`; `aria-` in 109 app files. I saw no a11y browser test beyond focus tests.
- **Open:** W10 (VoiceOver and Narrator over a windowed 2 MB page, owner by hand); the L23 whole-page setting for screen readers; a 200% text gate.
