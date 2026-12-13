// The look on the page: the window's chrome painted once from the look in use, and each pane
// painted from `resolve` with its own context (the kind its document was read as, its path, its width), so a rule such
// as "files in reading/ use Book" or "in a narrow pane, tighten the page" holds pane by pane. Repainted when the look
// changes, a pane opens, closes or changes width, the system turns dark, or more contrast is asked for. First text never
// waits on it: the default theme's values are inlined in index.html as before, and the looks are read after the launch.
import type { Scheme } from '@marxy/theme';
import type { AppShell } from '../app-types.ts';
import type { AppPanes } from '../pane/index.ts';
import { paneKind } from '../pane/dom.ts';
import { adoptRuntimeSheet } from '@marxy/theme/src/loader.ts';
import { paintLangColour, setLookVars } from '../theme/lang-colour.ts';
import { onReaderConfigApplied, reapplyReaderConfig } from '../theme/reader-config.ts';
import { loadLooks, lookState, looksOn, onLookChange } from './store.ts';
import css from './look.css?inline';
import { lookContext } from './painted.ts';
import { clearEl, paintFrame, type PanePreview } from './apply.ts';

export interface LookPainter {
  /** Paints now (a test, or the Studio after a change it holds back). */
  paint(): void;
  /**
   * Shows `p` on the pane `host` in place of the look it wears, or ends the preview with null. Nothing is written
   * anywhere: not the store, not config.toml, no file; ending it paints the pane as the store says.
   */
  preview(host: HTMLElement, p: PanePreview | null): void;
  /** Views the whole window (chrome, variant, every pane) in `scheme`, or ends the view with null. Writes nothing. */
  view(scheme: Scheme | null): void;
  stop(): void;
}

let current: LookPainter | null = null;
/** The painter of this window, once the panes have one. */
export const lookPainter = (): LookPainter | null => current;

export function installLookPainter(panes: Pick<AppPanes, 'panes' | 'onChange'>, deps: { readonly shell: AppShell; readonly ready: Promise<unknown> }): LookPainter {
  const doc = document;
  const root = doc.documentElement;
  let wasOn = false;
  let queued = false;
  let relayoutTimer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;
  const previews = new Map<HTMLElement, PanePreview>();
  let viewed: Scheme | null = null;

  function relayout(): void {
    clearTimeout(relayoutTimer);
    relayoutTimer = setTimeout(() => {
      for (const pane of panes.panes) void pane.view.relayoutForTheme();
    }, 60);
  }

  function paint(): void {
    queued = false;
    if (stopped) return;
    const hosts = panes.panes.map((p) => p.host);
    // A preview or a view paints the looks over a page the theme paints, and goes back to it when it ends.
    for (const h of [...previews.keys()]) if (!hosts.includes(h)) previews.delete(h);
    if (!looksOn() && previews.size === 0 && viewed === null) {
      if (!wasOn) return;
      wasOn = false;
      clearEl(root);
      for (const h of hosts) clearEl(h);
      setLookVars(false, doc);
      // The look painted over config.toml's sizes, measure and variant: they come back as the file says them now.
      reapplyReaderConfig(root);
      relayout();
      return;
    }
    const firstTime = !wasOn;
    wasOn = true;
    const state = lookState();
    const env = lookContext(doc);
    const inputs = panes.panes.map((p) => ({ host: p.host, kind: paneKind(p.host), path: p.path(), width: p.host.clientWidth || doc.documentElement.clientWidth }));
    const moved = paintFrame(doc, state, env, inputs.map((i) => ({ ...i, path: i.path ?? '' })), { previews, view: viewed });
    setLookVars(true, doc);
    paintLangColour(doc);
    if (moved || firstTime) relayout();
  }

  function queue(): void {
    if (queued || stopped) return;
    queued = true;
    requestAnimationFrame(() => paint());
  }

  adoptRuntimeSheet(doc, 'marxy-look-style', css);
  const offStore = onLookChange(queue);
  const offPanes = panes.onChange(queue);
  const offConfig = onReaderConfigApplied(queue);
  const attrs = new MutationObserver(queue);
  attrs.observe(root, { attributes: true, attributeFilter: ['data-marxy-contrast', 'data-marxy-variant'] });
  const kinds = new MutationObserver(queue);
  const sizes = new ResizeObserver(queue);
  const watchHosts = (): void => {
    for (const pane of panes.panes) {
      kinds.observe(pane.host, { attributes: true, attributeFilter: ['data-marxy-kind'] });
      sizes.observe(pane.host);
    }
  };
  watchHosts();
  const offWatch = panes.onChange(watchHosts);
  const dark = window.matchMedia('(prefers-color-scheme: dark)');
  dark.addEventListener('change', queue);
  // The clock decides night in "clock" mode: looked at again every few minutes.
  const clock = setInterval(() => {
    if (looksOn() && lookState().mode === 'clock') queue();
  }, 300_000);

  void Promise.resolve(deps.ready)
    .catch(() => undefined)
    .then(() => loadLooks(deps.shell));

  const painter: LookPainter = {
    paint,
    preview(host, p) {
      if (p) previews.set(host, p);
      else previews.delete(host);
      paint();
    },
    view(scheme) {
      viewed = scheme;
      paint();
    },
    stop() {
      stopped = true;
      offStore();
      offPanes();
      offConfig();
      offWatch();
      attrs.disconnect();
      kinds.disconnect();
      sizes.disconnect();
      dark.removeEventListener('change', queue);
      clearInterval(clock);
      clearTimeout(relayoutTimer);
      if (current === painter) current = null;
    },
  };
  current = painter;
  return painter;
}
