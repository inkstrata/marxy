// The look on the page: the window's chrome painted once from the look in use, and each pane
// painted from `resolve` with its own context (the kind its document was read as, its path, its width), so a rule such
// as "files in reading/ use Book" or "in a narrow pane, tighten the page" holds pane by pane. Repainted when the look
// changes, a pane opens, closes or changes width, the system turns dark, or more contrast is asked for. First text never
// waits on it: the default theme's values are inlined in index.html as before, and the looks are read after the launch.
import { scaleClass } from '@marxy/core';
import { resolve, schemeOf, type LookContext, type LookState, type LookTweaks, type Resolved, type Scheme } from '@marxy/theme';
import type { AppShell } from '../app-types.ts';
import type { AppPanes } from '../pane/index.ts';
import { adoptRuntimeSheet } from '@marxy/theme/src/loader.ts';
import { paintLangColour, setLookVars } from '../theme/lang-colour.ts';
import type { SettingsFolder } from '../theme/settings-folder.ts';
import { onReaderConfigApplied, reapplyReaderConfig } from '../theme/reader-config.ts';
import { loadLooks, lookFilesChanged, lookState, looksOn, onLookChange } from './store.ts';
import css from './look.css?inline';
import { lookContext, paneInput } from './painted.ts';
import { clearEl, paintFrame, resolvePane, type PanePreview } from './apply.ts';
import { drawnBy, standDown, standIn, standing } from './stand.ts';
import { themeLookId } from './theme-look.ts';

/** The focused pane as Look tunes it: its host, and what its look is resolved from. */
export interface LookPage {
  readonly host: HTMLElement;
  /** The box its page is drawn in now: the pane, or what stands in for a big page being shown something. */
  readonly drawn: HTMLElement;
  readonly context: LookContext;
  /** What the pane shows keeps its own look (a picture, a PDF's paper): the window's look is the one to change. */
  readonly unset: boolean;
}

/** What a sample page is read as: its kind, its path and its width, not the pane's. */
export type SampleOf = Pick<LookContext, 'kind' | 'path' | 'width'>;

export interface LookPainter {
  /** Paints now (a test). */
  paint(): void;
  /** The focused pane, as it is now. */
  page(): LookPage;
  /** Paints `state` in place of the store's until told otherwise (a dial moved and not yet committed), on the next frame; null goes back. */
  live(state: LookState | null): void;
  /** Runs after every paint and every change of the focused pane or its document; returns what takes it back. */
  onPaint(cb: () => void): () => void;
  /**
   * Shows `p` on the pane `host` in place of the look it wears, or ends the preview with null. Nothing is written
   * anywhere: not the store, not config.toml, no file; ending it paints the pane as the store says.
   */
  preview(host: HTMLElement, p: PanePreview | null): void;
  /**
   * What a sample page on the pane `host` is set with now, as that pane is painted (a dial moving, a preview, a view):
   * the rules read `at`. Null while a theme that is no look paints the page: the sample then takes the page's own values.
   */
  sample(host: HTMLElement, at: SampleOf): Resolved | null;
  /** The look the pane `host` is shown in, with `laid` over its changes, set on a sample read as `at`; no rule of path or kind picks another. */
  trial(host: HTMLElement, at: SampleOf, laid: LookTweaks): Resolved;
  /** Views the whole window (chrome, variant, every pane) in `scheme`, or ends the view with null. Writes nothing. */
  view(scheme: Scheme | null): void;
  stop(): void;
}

/** The viewers whose page is the file's own picture: no look's colours or type reach it. */
const OWN_PAGE: ReadonlySet<string> = new Set(['image', 'pdf', 'media']);

function keepsItsOwn(pane: AppPanes['focused']): boolean {
  const viewer = pane.content.viewer();
  return viewer != null && viewer.owns(pane.view.mode) && OWN_PAGE.has(viewer.kind);
}

/** How long a dial rests before a big page is painted with what it says. */
const REST_MS = 700;

/** A page whose whole is too much to style again for something only being shown: a heavy or huge file in Read. */
function isBig(pane: AppPanes['focused']): boolean {
  const store = pane.content.store();
  return store != null && pane.view.mode === 'rendered' && scaleClass(store.snapshot().scale) !== 'normal' && pane.content.viewer()?.owns('rendered') !== true;
}

let current: LookPainter | null = null;
/** The painter of this window, once the panes have one. */
export const lookPainter = (): LookPainter | null => current;

export function installLookPainter(panes: Pick<AppPanes, 'panes' | 'focused' | 'onChange'>, deps: { readonly shell: AppShell; readonly ready: Promise<unknown>; /** The settings folder, for an edit of the looks' files made outside. */ readonly folder: Pick<SettingsFolder, 'hear'> }): LookPainter {
  const doc = document;
  const root = doc.documentElement;
  const painted = new Set<() => void>();
  let liveState: LookState | null = null;
  let wasOn = false;
  let queued = false;
  let relayoutTimer: ReturnType<typeof setTimeout> | undefined;
  const moving = new Set<HTMLElement>();
  /** A dial was moved a moment ago: a big page still waits to be painted. */
  let resting = false;
  let restTimer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;
  const previews = new Map<HTMLElement, PanePreview>();
  let viewed: Scheme | null = null;

  function relayout(hosts: ReadonlySet<HTMLElement> | null): void {
    // A burst of paints is one relayout, of every pane any of them moved.
    for (const h of hosts ?? panes.panes.map((p) => p.host)) moving.add(h);
    clearTimeout(relayoutTimer);
    relayoutTimer = setTimeout(() => {
      const due = panes.panes.filter((pane) => moving.has(pane.host));
      moving.clear();
      for (const pane of due) void pane.view.relayoutForTheme();
    }, 60);
  }

  function paint(): void {
    queued = false;
    if (stopped) return;
    paintLook();
    for (const cb of [...painted]) cb();
  }

  function paintLook(): void {
    const hosts = panes.panes.map((p) => p.host);
    for (const h of [...previews.keys()]) if (!hosts.includes(h)) previews.delete(h);
    const state = liveState ?? lookState();
    const env = lookContext(doc);
    const inputs = panes.panes.map((p) => ({ host: p.host, ...paneInput(p) }));
    // A big page only being shown something has its screen stand in for it, and one under a dial is painted when the dial rests.
    const big = new Set(previews.size > 0 || liveState !== null || resting ? panes.panes.filter(isBig).map((p) => p.host) : []);
    const waits = liveState !== null || resting ? big : new Set<HTMLElement>();
    const over = { previews: new Map([...previews].filter(([h]) => !big.has(h))), view: viewed };
    for (const input of inputs) {
      const shown = big.has(input.host) && (waits.has(input.host) || previews.has(input.host));
      if (shown) standIn(input.host, resolvePane(state, env, input, viewed ?? schemeOf(state, env), { previews, view: viewed }));
    }
    for (const h of standing()) if (!waits.has(h) && !(big.has(h) && previews.has(h))) standDown(h);

    // A preview or a view paints the looks over a page the theme paints, and goes back to it when it ends.
    if (!looksOn() && over.previews.size === 0 && viewed === null && liveState === null) {
      if (!wasOn) return;
      wasOn = false;
      clearEl(root);
      for (const h of hosts) clearEl(h);
      setLookVars(false, doc);
      // The look painted over config.toml's sizes, measure and variant: they come back as the file says them now.
      reapplyReaderConfig(root);
      relayout(null);
      return;
    }
    // A value changed on the window is looked for again in every block of every page: the window waits with a big one.
    if (waits.size > 0) return;
    const firstTime = !wasOn;
    wasOn = true;
    const moved = paintFrame(doc, state, env, inputs, over);
    setLookVars(true, doc);
    paintLangColour(doc);
    if (firstTime) relayout(null);
    else if (moved.size > 0) relayout(moved);
  }

  /** The dial rests: a big page is painted whole, once. */
  function rest(): void {
    clearTimeout(restTimer);
    restTimer = setTimeout(() => {
      resting = false;
      queue();
    }, REST_MS);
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
  const offFiles = deps.folder.hear('looks', () => void lookFilesChanged());
  const attrs = new MutationObserver(queue);
  attrs.observe(root, { attributes: true, attributeFilter: ['data-marxy-contrast', 'data-marxy-variant'] });
  const kinds = new MutationObserver(queue);
  const sizes = new ResizeObserver(queue);
  const heard = new WeakSet<object>();
  const watchHosts = (): void => {
    for (const pane of panes.panes) {
      kinds.observe(pane.host, { attributes: true, attributeFilter: ['data-marxy-kind'] });
      sizes.observe(pane.host);
      if (heard.has(pane)) continue;
      heard.add(pane);
      // The page scrolls under its stand-in, which is drawn again at the new place.
      pane.view.onScroll(() => {
        if (standing().includes(pane.host)) queue();
      });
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

  /** What `host` is shown with now: the state read, the scheme it is seen in, and the look that stands whatever the rules say. */
  function shownOn(host: HTMLElement): { readonly state: LookState; readonly scheme: Scheme; readonly id: string | null; readonly theme: boolean } {
    const state = liveState ?? lookState();
    const p = previews.get(host);
    // While the theme paints the page it wears the theme's own look, in the variant on screen.
    const theme = !looksOn() && liveState === null && !p;
    const decided = theme ? (root.getAttribute('data-marxy-variant') === 'light' ? 'day' : 'night') : schemeOf(state, lookContext(doc));
    return { state: p?.state ?? state, scheme: viewed ?? p?.scheme ?? decided, id: p?.id ?? (theme ? themeLookId() : null), theme };
  }

  const painter: LookPainter = {
    paint,
    page() {
      const pane = panes.focused;
      return {
        host: pane.host,
        drawn: drawnBy(pane.host),
        unset: keepsItsOwn(pane),
        context: { ...lookContext(doc), ...paneInput(pane) },
      };
    },
    live(state) {
      if (state === liveState) return;
      liveState = state;
      resting = true;
      rest();
      queue();
    },
    onPaint(cb) {
      painted.add(cb);
      return () => painted.delete(cb);
    },
    preview(host, p) {
      if (p) previews.set(host, p);
      else previews.delete(host);
      paint();
    },
    sample(host, at) {
      const s = shownOn(host);
      if (s.theme && s.id === null && viewed === null) return null;
      const env = lookContext(doc);
      if (s.theme) return resolve(s.state, { ...env, ...at, scheme: s.scheme }, s.id === null ? {} : { id: s.id });
      return resolvePane(liveState ?? lookState(), env, { host, kind: at.kind ?? null, path: at.path ?? '', width: at.width ?? 900 }, s.scheme, { previews, view: viewed });
    },
    trial(host, at, laid) {
      const s = shownOn(host);
      const ctx = { ...lookContext(doc), scheme: s.scheme };
      const pane = panes.panes.find((p) => p.host === host);
      const id = s.id ?? resolve(s.state, { ...ctx, ...(pane ? paneInput(pane) : at) }).look.id;
      return resolve(s.state, { ...ctx, ...at }, { id, tweaks: { ...s.state.tweaks[id], ...laid } });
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
      offFiles();
      offWatch();
      attrs.disconnect();
      kinds.disconnect();
      sizes.disconnect();
      dark.removeEventListener('change', queue);
      clearInterval(clock);
      clearTimeout(relayoutTimer);
      clearTimeout(restTimer);
      for (const h of standing()) standDown(h);
      if (current === painter) current = null;
    },
  };
  current = painter;
  return painter;
}
