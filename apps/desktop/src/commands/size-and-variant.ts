// The text size and the light or dark variant of the page in front, for every key and command that changes them. While a
// look paints the page they are the look's (look.toml); while the theme paints it they are config.toml's. So a change is
// always made where the reader sees it. One the page would not show is not made: nothing is written, and a key says
// where the thing is set.
import { LOOKS, lookById, merged, resolveWindow, rulesOf, setMode, tweak, type LookState } from '@marxy/theme';
import type { AppShell } from '../app-types.ts';
import { appPageName } from '../document/page-address.ts';
import { lookContext, paneResolved, shownLookId } from '../look/painted.ts';
import { lookState, looksOn, setLookState } from '../look/store.ts';
import { themeLookId } from '../look/theme-look.ts';
import { notify } from '../notices/index.ts';
import { DEFAULT_SIZE, MAX_SIZE, MIN_SIZE, applyReaderConfig, currentTextSize, currentVariant, writeReaderKey } from '../theme/reader-config.ts';
import type { PaneViewer } from '../viewers/types.ts';
import { appHandle } from './app-handle.ts';
import type { AppContext } from './registry.ts';

/** The ends of a look's size, as Look's dial and the look at hand have them. */
const LOOK_MIN = 14;
const LOOK_MAX = 34;

const focusedPane = () => appHandle()?.panes().focused;

/** Writes one key; false (after an error notice) when config.toml could not be updated. */
export async function remember(ctx: AppContext, key: 'variant' | 'size' | 'theme', tomlValue: string): Promise<boolean> {
  const shell = appHandle()?.shell as AppShell | undefined;
  if (!shell) return false;
  try {
    await writeReaderKey(shell, key, tomlValue);
    return true;
  } catch (e) {
    ctx.showNotice(`config.toml could not be updated: ${e instanceof Error ? e.message : String(e)}`, { kind: 'error' });
    return false;
  }
}

// ---- the text size --------------------------------------------------------------------------------------------------

/** The viewers that set none of their page at the reader's text size: a picture, a sheet's cells, a page with sizes of its own. */
const OWN_SIZES: ReadonlySet<PaneViewer['kind']> = new Set(['card', 'image', 'pdf', 'sqlite', 'sheet', 'mail', 'page', 'font', 'media']);

/** Whether the page in front has text the text size changes. */
function takesSize(): boolean {
  const pane = focusedPane();
  const viewer = pane?.content.viewer();
  if (!pane || !viewer || !viewer.owns(pane.view.mode)) return true;
  return viewer.kind === 'app' ? appPageName(viewer.path) === 'specimen' : !OWN_SIZES.has(viewer.kind);
}

/** The size of the look the page in front wears: the look's number, as Look and the look at hand say it. */
const lookSize = (s: LookState): number => merged(s, shownLookId(s, focusedPane())).size;

/** The size the page in front is set at under `s`: a look's own, or what a rule makes of it. */
const shownSize = (s: LookState): number => {
  const pane = focusedPane();
  return pane ? paneResolved(s, pane).facts.size : lookSize(s);
};

/** `next` in the store when the page in front would be set at another size under it; else the rule that sets it is named. */
function takeLookSize(s: LookState, next: LookState | undefined): void {
  if (next) return setLookState(next);
  const pane = focusedPane();
  const why = pane ? paneResolved(s, pane).why.map((w) => w.rule) : [];
  const rule = rulesOf(s).find((r) => r.set?.size !== undefined && why.includes(r.id));
  if (rule) notify({ kind: 'info', text: `A rule sets the text size here: “${rule.label}” · change it in Look, under Adapts`, fades: true });
}

/** The first step from the look's size that way that the page shows: a rule may hold a page at one size over several. */
function stepped(s: LookState, by: 1 | -1): LookState | undefined {
  const id = shownLookId(s, focusedPane());
  const now = shownSize(s);
  for (let size = lookSize(s) + by; size >= LOOK_MIN && size <= LOOK_MAX; size += by) {
    const next = tweak(s, 'size', size, id);
    if ((shownSize(next) - now) * by > 0) return next;
  }
  return undefined;
}

async function setSize(ctx: AppContext, size: number): Promise<void> {
  applyReaderConfig(document.documentElement, { size });
  await appHandle()?.relayout();
  await remember(ctx, 'size', String(size));
}

/** Whether the page in front can be set a step larger (1) or smaller (-1). */
export function canStepSize(by: 1 | -1): boolean {
  if (!takesSize()) return false;
  const next = (looksOn() ? lookSize(lookState()) : currentTextSize()) + by;
  return by > 0 ? next <= (looksOn() ? LOOK_MAX : MAX_SIZE) : next >= (looksOn() ? LOOK_MIN : MIN_SIZE);
}

/** While config.toml's size is the page's, a size written in the file by hand is taken before it is changed. */
async function sizeAsTheFileSays(): Promise<void> {
  if (!looksOn()) await appHandle()?.configFile.look();
}

export async function stepSize(ctx: AppContext, by: 1 | -1): Promise<void> {
  await sizeAsTheFileSays();
  if (!canStepSize(by)) return;
  if (looksOn()) return takeLookSize(lookState(), stepped(lookState(), by));
  await setSize(ctx, currentTextSize() + by);
}

/** Whether the size is other than its default: the look's own, or 20 px. */
export function canResetSize(): boolean {
  if (!takesSize()) return false;
  const s = lookState();
  return looksOn() ? s.tweaks[shownLookId(s, focusedPane())]?.size !== undefined : currentTextSize() !== DEFAULT_SIZE;
}

export async function resetSize(ctx: AppContext): Promise<void> {
  await sizeAsTheFileSays();
  if (!canResetSize()) return;
  if (!looksOn()) return setSize(ctx, DEFAULT_SIZE);
  const s = lookState();
  const next = tweak(s, 'size', undefined, shownLookId(s, focusedPane()));
  takeLookSize(s, shownSize(next) === shownSize(s) ? undefined : next);
}

// ---- light or dark --------------------------------------------------------------------------------------------------

type Variant = 'light' | 'dark';

/** The state that shows `variant` where the reader sees it, the window or the page in front; undefined when neither would change. */
function lookIn(variant: Variant): LookState | undefined {
  const s = lookState();
  const next = setMode(s, variant === 'light' ? 'day' : 'night');
  const pane = focusedPane();
  const seen = (state: LookState): string => `${resolveWindow(state, lookContext()).scheme} ${pane ? paneResolved(state, pane).scheme : ''}`;
  return seen(next) === seen(s) ? undefined : next;
}

/** The look the page is painted from, when it is drawn for one variant only (Fjord, as a look or as config.toml's theme). */
function oneVariant(): { readonly name: string; readonly variant: Variant } | null {
  const s = lookState();
  const look = looksOn() ? lookById(s, shownLookId(s, focusedPane())) : LOOKS.find((l) => l.id === themeLookId());
  return look?.only ? { name: look.name, variant: look.only === 'night' ? 'dark' : 'light' } : null;
}

/** Whether asking for `variant` would change the page: not when it is that already, or is drawn for one variant only. */
export function canUseVariant(variant: Variant): boolean {
  return looksOn() ? lookIn(variant) !== undefined : oneVariant() === null && currentVariant() !== variant;
}

export async function useVariant(ctx: AppContext, variant: Variant): Promise<void> {
  if (!canUseVariant(variant)) {
    const one = oneVariant();
    if (one) notify({ kind: 'info', text: `${one.name} is drawn ${one.variant} only, so the page stays ${one.variant} · choose another look for a ${one.variant === 'dark' ? 'light' : 'dark'} page`, fades: true });
    return;
  }
  if (looksOn()) return setLookState(lookIn(variant)!);
  applyReaderConfig(document.documentElement, { variant });
  await appHandle()?.relayout();
  await remember(ctx, 'variant', `"${variant}"`);
}
