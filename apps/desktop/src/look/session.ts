// Look's session: the state a reader's tuning of the looks keeps while it is open. It holds the looks as they were found,
// the dials' live changes laid over the store until they are committed, the first change (which turns the looks on, from
// the theme's own look), the look the dials change by the focused page's rules, and Revert. Look's panels run on it
// (look/kit); it draws nothing and reaches for no element.
import {
  resolve,
  schemeOf,
  setLook,
  layOver,
  merged,
  setMode,
  tweak,
  type LookContext,
  type LookState,
  type LookTweaks,
  type Scheme,
} from '@marxy/theme';
import { lookContext } from './painted.ts';
import { holdLookChange, lookState, looksOn, setLookState } from './store.ts';
import { currentMeasure, currentTextSize } from '../theme/reader-config.ts';
import { themeLookId as themeLook } from './theme-look.ts';

/** A dial's changes are put in the store this long after the last move. */
export const COMMIT_MS = 250;

/** The look being edited as the session found it. */
export interface Found {
  /** The whole state then: a page's rules pick its look from it, for Before. */
  readonly state: LookState;
  /** The scheme on screen then. */
  readonly scheme: Scheme;
  readonly id: string;
  readonly tweaks: LookTweaks;
  /** The theme's own values, read off the page, when no look painted it: nothing else has its colours. */
  readonly theme?: Readonly<Record<string, string>>;
}

export interface LookSession {
  /** Whether the theme (not the looks) painted the page when the session began. */
  readonly themeAtOpen: boolean;
  /** The scheme on screen now: the variant the page is painted in. */
  onScreen(): Scheme;
  /** The store as it was found, for Before and Revert. */
  found(): Found;
  /** The store's state with the live change laid over. */
  state(): LookState;
  /** The look the dials change: the theme's own while the theme paints the page, else the look `ctx` resolves to. */
  editId(ctx: LookContext, scheme?: Scheme): string;
  /** A dial moved: shown at once, put in the store after COMMIT_MS. */
  set<K extends keyof LookTweaks>(key: K, value: LookTweaks[K], id: string): void;
  /** A dial back to the look's own value; `id` is asked for once the live change is committed, as that may turn the looks on. */
  reset(key: keyof LookTweaks, id: () => string): void;
  /** A change of look or rules: the live change committed first, then `next` taken. */
  apply(next: LookState, opts?: { readonly mine?: string; readonly removed?: string }): void;
  /** The state as the first change makes it while the theme paints the page. */
  seeded(s: LookState, chosen?: boolean): LookState;
  /** A look chosen outright, in the appearance `next` says: the live change committed first, then `next` taken as it is. */
  choose(next: LookState): void;
  /** Whether a live change is waiting to be committed. */
  live(): boolean;
  /** Whether the looks are other than they were found (a theme saved since does not count). */
  moved(): boolean;
  /** The live change goes into the store now. */
  commit(): void;
  /** The looks go back to how they were found; a theme saved since stays saved. */
  revert(): void;
  /** Commits and lets go of the store's hold. */
  close(): void;
}

export interface SessionOptions {
  /** The path the session's looks are read for, to say which look was found. */
  readonly path: string;
  /** A live change was made or taken: the view paints again. */
  readonly changed: () => void;
  /** Said once, when a change turns the looks on. */
  readonly firstChange?: () => void;
  /** The scheme the window is in when it is only being seen in another (a view of Day or Night); null for what is on screen. */
  readonly worn?: () => Scheme | null;
}

/** The sizes a look's file takes (look-state.ts). */
const SIZES = [12, 40] as const;

/** The two states dress every page the same; the themes of the reader's own are left out, as Revert leaves them. */
const sameLooks = (a: LookState, b: LookState): boolean => a === b || JSON.stringify({ ...a, mine: null }) === JSON.stringify({ ...b, mine: null });

export function createLookSession(opts: SessionOptions): LookSession {
  const env = lookContext();
  const onScreen = (): Scheme => opts.worn?.() ?? (document.documentElement.getAttribute('data-marxy-variant') === 'light' ? 'day' : 'night');
  const themeAtOpen = !looksOn();
  const atOpen = themeLook();
  let wasOn = looksOn();
  // Taken before anything moves: Before is the look as the session found it.
  let foundState = lookState();
  let foundLook: Found = (() => {
    const s = foundState;
    const r = resolve(s, { ...env, kind: 'article', path: opts.path, width: 900 });
    const id = atOpen ?? r.look.id;
    const base = { state: s, scheme: onScreen(), id, tweaks: { ...(s.tweaks[id] ?? {}) } };
    if (!themeAtOpen) return base;
    // No look has the theme's colours: Before is the theme itself, its values read off the page now.
    const cs = getComputedStyle(document.documentElement);
    const theme = Object.fromEntries(Object.keys(r.tokens).map((k) => [k, cs.getPropertyValue(k).trim() || 'initial']));
    return { ...base, theme };
  })();
  let live: { readonly id: string; tweaks: LookTweaks } | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let told = false;

  /**
   * The theme's look with the text size and measure config.toml sets, which the page has while the theme paints it. A size or
   * a measure the reader gave that look before is theirs, and stands.
   */
  const asSet = (s: LookState): LookState => {
    const id = themeLook() ?? s.id;
    const kept = s.tweaks[id] ?? {};
    const size = Math.min(SIZES[1], Math.max(SIZES[0], currentTextSize()));
    const measure = currentMeasure();
    const sized = kept.size !== undefined || merged(s, id).size === size ? s : tweak(s, 'size', size, id);
    return measure === null || kept.measure !== undefined || merged(sized, id).measure === measure ? sized : tweak(sized, 'measure', measure, id);
  };

  /**
   * The first change made while the theme paints the page starts from the theme's own look (Ink's, by default) and keeps
   * the window in the variant on screen: the page does not jump when the looks take it over.
   */
  const seeded = (s: LookState, chosen = false): LookState => {
    const own = themeLook();
    // A look chosen outright (a row on the shelf, a look saved) is kept; a dial or a switch starts from the theme's own.
    const next = chosen ? s : asSet(own && s.id !== own ? setLook(s, own) : s);
    return schemeOf(next, lookContext()) === onScreen() ? next : setMode(next, onScreen());
  };

  const tellOnce = (wasThemePainting: boolean): void => {
    if (!wasThemePainting || told) return;
    told = true;
    opts.firstChange?.();
  };

  const state = (): LookState => {
    const s = looksOn() ? lookState() : live ? seeded(lookState()) : asSet(lookState());
    if (!live) return s;
    return { ...s, tweaks: { ...s.tweaks, [live.id]: { ...(s.tweaks[live.id] ?? {}), ...live.tweaks } } };
  };

  function commit(): void {
    clearTimeout(timer);
    timer = undefined;
    if (!live) return;
    const { id, tweaks } = live;
    live = null;
    const theme = !looksOn();
    let s = theme ? seeded(lookState()) : lookState();
    for (const [k, v] of Object.entries(tweaks)) s = tweak(s, k as keyof LookTweaks, v as never, id);
    setLookState(s);
    tellOnce(theme);
  }

  holdLookChange({
    commit,
    // An edit made in the files while Look is open is what Before and Revert go back to, where it said something new.
    edited(from, to) {
      foundState = layOver(foundState, from.state, to.state);
      if (to.on !== from.on) wasOn = to.on;
      foundLook = { ...foundLook, state: foundState, tweaks: { ...(foundState.tweaks[foundLook.id] ?? {}) } };
    },
  });

  return {
    themeAtOpen,
    onScreen,
    found: () => foundLook,
    state,
    editId: (ctx, scheme) => themeLook() ?? resolve(state(), ctx, scheme ? { scheme } : {}).look.id,
    set(key, value, id) {
      if (live && live.id !== id) commit();
      live ??= { id, tweaks: {} };
      live.tweaks = { ...live.tweaks, [key]: value };
      opts.changed();
      if (timer === undefined) timer = setTimeout(commit, COMMIT_MS);
    },
    reset(key, id) {
      if (live?.tweaks && key in live.tweaks) {
        const { [key]: _gone, ...rest } = live.tweaks;
        live.tweaks = rest;
      }
      const theme = !looksOn();
      commit();
      const s = looksOn() ? lookState() : seeded(lookState());
      setLookState(tweak(s, key, undefined, id()));
      tellOnce(theme);
    },
    apply(next, more = {}) {
      const theme = !looksOn();
      const chosen = next.id !== lookState().id;
      commit();
      // A live change has turned the looks on by now, and `next` was made over it.
      setLookState(looksOn() ? next : seeded(next, chosen), more);
      tellOnce(theme);
    },
    seeded,
    choose(next) {
      const theme = !looksOn();
      commit();
      setLookState(next);
      tellOnce(theme);
    },
    live: () => live !== null,
    moved: () => live !== null || looksOn() !== wasOn || !sameLooks(lookState(), foundState),
    commit,
    revert() {
      clearTimeout(timer);
      timer = undefined;
      live = null;
      // The reader's own looks as they are now (one saved since stays saved); every look's changes as they were found.
      setLookState({ ...foundState, mine: lookState().mine }, { on: wasOn });
      opts.changed();
    },
    close() {
      commit();
      holdLookChange(null);
    },
  };
}
