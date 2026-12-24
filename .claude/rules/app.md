---
paths:
  - "apps/desktop/src/**/*.ts"
---

# The app (`apps/desktop/src`)

- **A privileged operation has two implementations.** It is a method of `Shell` (or `AppShell` in
  `app-types.ts`), written in `shell/tauri.ts` and in `shell/memory.ts`, which the browser build and the tests
  use. `@tauri-apps` and `invoke(` appear only under `shell/`.
- **Pass what is needed.** Viewers, renderers, document code, Source and the view take an interface with only
  the calls they make. `appHandle()` is for `commands/` and the files directly in `src`. `check-coupling` holds
  the counts.
- **Import core from `@marxy/core`.** If the name is not exported, export it from `packages/core/src/index.ts`.
- **A chord is a `key` on a command** in `commands/registry.ts`, never a new listener. Whether a modal owns the
  keyboard is `pageModalOpen` (`pane/keys.ts`); a sheet marks itself `role="dialog"` and `aria-modal="true"`.
  Do not mend a key with `stopPropagation` or the capture phase: find the dispatcher that should own it.
- **A handler that reads `.key`** asks `mayAct(` first, and one that reads Enter or Escape asks `composing(`
  (`keys/event.ts`).
- **Every listener, observer and timer goes with its owner:** a `signal`, or a remove on `destroy`, in the same
  change.
- **New behaviour gets a module.** `view/rendered-view.ts` and `palette/view.ts` are held to their size.
- **HTML reaches the page sanitised,** and only from the files `innerHtmlAllowedIn` lists in
  `scripts/registry.json`. New `data-marxy-*` attributes, `marxy:` events, startup marks and private
  `--marxy-*` properties go in the same file.
- **Words about a file** come from `packages/core/src/kind/words.ts`, sizes from `sizeWords`, counts from
  `plural`. The verdict comes first ([principles.md](../../docs/principles.md#what-the-app-says-about-a-file)).
- **Every right-click opens Marxy's menu:** a surface gives its menu with `provideMenu` (`menu/context.ts`).
