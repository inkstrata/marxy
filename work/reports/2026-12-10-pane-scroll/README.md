# A wheel over a rail panel scrolls the page behind it

The owner's report, 10 Dec: the main page scrolls when scrolling on a panel. Investigated in the browser build on
`main` at the commit this branch was cut from; filed as row B110 in `work/todo.md`.

**What happens.** In a single pane the page is the document's own scroller (`document.scrollingElement`), and the
drawer's panel body (`.marxy-l-body`, `packages/theme/src/left.css:66`) is a separate scroller drawn over it with
`overscroll-behavior` left at `auto`. So the browser chains the wheel: a panel with nothing to scroll passes every wheel
to the page, and a panel that does scroll passes the next gesture to the page once it reaches its end. The rail does the
same.

**Proof.** `probe.mjs` (output `probe.out`) plants a file of 300 headings, keeps the drawer open and switches panels with
Alt+2 to Alt+9, then sends one wheel gesture of 300 px from each panel's top and a fresh one from its end:

- Places (Alt+1, 100 px to scroll) and Outline (Alt+3, 5940 px): the panel scrolls from its top and the page stays;
  from the panel's end, the page moves 300 px.
- The seven panels with nothing to scroll: the page moves 300 px on every gesture.

`others.mjs` (`others.out`): a wheel over the rail moves the page 300 px. An app page over the document was not shown
by the probe's open call, so it is not checked.

**The fix, tried without a source change.** `contain.mjs` (`contain.out`) runs the same probe with
`.marxy-l-body { overscroll-behavior: contain; }` added by a style tag: the page stays at 0 for every panel, including
those with nothing to scroll, from the top and from the end. WebView2 is Chromium, so the real window on Windows should
match; WKWebView has honoured `overscroll-behavior` since Safari 16.

**A probe mistake, for the record.** The first probe pressed Alt+1, which folds the drawer (Places is open at boot);
the panel body measured after that was the folded drawer's, so its "the pane covers the panel" result was not a bug.

Run any of them from the worktree: `pnpm --filter @marxy/desktop shots <absolute path to the .mjs>`.
