---
paths:
  - "packages/theme/**"
  - "packages/typeset/**"
  - "apps/desktop/src/look/**"
  - "apps/desktop/src/studio/**"
---

# Looks and type (`packages/theme`, `packages/typeset`)

- Theme sheets are generated. Edit `packages/theme/src/looks/<id>.ts`, then run
  `node packages/theme/scripts/write-theme-sheets.mjs`.
- A token is added in `packages/theme/src/tokens.css` with a comment, and `node scripts/check-tokens.mjs --write`
  records it. Every look meets the contrast floors (`gate-contrast`).
- `packages/theme/src/frame.css` draws every scrollbar. A rule that sets `scrollbar-color`, or a
  `scrollbar-width` other than `none`, turns it off for its box and everything inside.
- Fonts are under the SIL Open Font License. No runtime `<style>` elements.
- The typesetter reads everything, then writes everything: two layouts a batch, however many paragraphs. It
  takes nothing from the app but its options.
- A change to how lines break is judged on text full of paths and code spans as well as on prose. Look at both.
