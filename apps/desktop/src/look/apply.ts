// Look's paint, without the painter's watching: the window's chrome and each pane painted from a state, with a preview laid
// over a pane (another look, or the store as it was, for Before) and a view of the whole window in Day or Night. It
// reaches only for the elements it is given and writes only styles and attributes on them: no store, no settings, no file.
// The painter (paint.ts) decides when; this decides what, so a test can run it on bare elements.
import { applyVariant, resolve, resolveWindow, type LookContext, type LookState, type LookTweaks, type Resolved, type Scheme } from '@marxy/theme';
import { notePainted } from './painted.ts';

const LOOK_ATTR = 'data-marxy-look';
const PARA_ATTR = 'data-marxy-look-para';
const SCHEME_ATTR = 'data-marxy-scheme';
const ALIGN_ATTR = 'data-marxy-look-align';

/** A look shown on one pane in place of the one it wears; nothing of it is kept. */
export interface PanePreview {
  /** The state it is read from: the store as it was found, for Before. The state painted when absent. */
  readonly state?: LookState;
  /** Another look by id (the rules stand aside for it), with changes laid over it. Absent: the state's own, by its rules. */
  readonly id?: string;
  readonly tweaks?: LookTweaks;
  /** The scheme it is seen in, whatever the window's: a look tried is seen as it is known (Paper as paper). A view comes first. */
  readonly scheme?: Scheme;
  /** The theme's own values, painted in place of any look's: the page as it was while the theme painted it. */
  readonly theme?: Readonly<Record<string, string>>;
}

/** What the painter shows besides the store: the previews by pane, and a scheme the whole window is viewed in. */
export interface Overlay {
  readonly previews: ReadonlyMap<HTMLElement, PanePreview>;
  readonly view: Scheme | null;
}

export interface PaneInput {
  readonly host: HTMLElement;
  readonly kind: string | null;
  readonly path: string;
  readonly width: number;
}

/** Every property and attribute painted on an element, so the theme comes back whole when the looks go off. */
const painted = new WeakMap<HTMLElement, { readonly props: string[]; readonly type: string }>();
/** The type part of a resolve: when it changes, the typesetter measures the page again. */
const typeKey = (r: Resolved): string =>
  Object.entries(r.tokens)
    .filter(([k]) => !/^--marxy-(color|tok|pl)-/.test(k))
    .map(([k, v]) => `${k}:${v}`)
    .join(';');

/** Paints `r` on one box; whether its type moved since the look painted on it last. */
export function paintEl(el: HTMLElement, r: Resolved): boolean {
  const before = painted.get(el);
  // A token the last paint set and this one does not (a preview's look has other tokens than the one it covered) goes.
  if (before) for (const k of before.props) if (!(k in r.tokens)) el.style.removeProperty(k);
  // A type token found changed under the same look was written over (a config.toml write): measured again too.
  let retyped = false;
  for (const [k, v] of Object.entries(r.tokens)) {
    if (el.style.getPropertyValue(k) === v) continue;
    el.style.setProperty(k, v);
    if (!/^--marxy-(color|tok|pl)-/.test(k)) retyped = true;
  }
  // Written only when it changes: a write of the same value still has the page's styles looked at again.
  if (el.getAttribute(LOOK_ATTR) !== r.look.id) el.setAttribute(LOOK_ATTR, r.look.id);
  if (el.getAttribute(SCHEME_ATTR) !== r.scheme) el.setAttribute(SCHEME_ATTR, r.scheme);
  // Only a pane is indented or justified: on the root they would reach every article under it (a pane a rule paints in
  // another look, a preview's).
  const pane = el !== el.ownerDocument.documentElement;
  if (pane && r.look.para === 'indent' && r.subject === 'prose') el.setAttribute(PARA_ATTR, 'indent');
  else el.removeAttribute(PARA_ATTR);
  // Justified prose (Book): base.css justifies it, and the ragged line breaker stands aside for it.
  if (pane && r.tokens['--marxy-justify'] === '1') el.setAttribute(ALIGN_ATTR, 'justify');
  else el.removeAttribute(ALIGN_ATTR);
  const type = typeKey(r);
  painted.set(el, { props: Object.keys(r.tokens), type });
  notePainted(pane ? el : null, r);
  return before !== undefined && (before.type !== type || retyped);
}

/** Takes everything the look painted off `el`, so the theme shows through whole. */
export function clearEl(el: HTMLElement): void {
  const was = painted.get(el);
  if (!was) return;
  for (const k of was.props) el.style.removeProperty(k);
  el.removeAttribute(LOOK_ATTR);
  el.removeAttribute(PARA_ATTR);
  el.removeAttribute(ALIGN_ATTR);
  el.removeAttribute(SCHEME_ATTR);
  painted.delete(el);
  notePainted(el.ownerDocument.documentElement === el ? null : el, null);
}

/** What a pane is painted with under the store's `state`, a preview over it and a view of the window. */
export function resolvePane(state: LookState, env: Omit<LookContext, 'kind' | 'path' | 'width'>, pane: PaneInput, scheme: Scheme, over: Overlay): Resolved {
  const p = over.previews.get(pane.host);
  const ctx: LookContext = { ...env, scheme: over.view ?? p?.scheme ?? scheme, kind: pane.kind, path: pane.path, width: pane.width };
  if (!p) return resolve(state, ctx);
  const r = resolve(p.state ?? state, ctx, p.id !== undefined ? { id: p.id, ...(p.tweaks ? { tweaks: p.tweaks } : {}) } : {});
  if (!p.theme) return r;
  // No look has the theme's own colours or type: its values go on as they were, set plainly (no look's indent or justify).
  return { ...r, look: { ...r.look, para: 'space' }, tokens: { ...p.theme, '--marxy-justify': '0', '--marxy-paragraph-indent': '0px' } };
}

/**
 * Paints the window and its panes. A scheme view is the window's scheme, for the chrome, the variant and every pane
 * (a previewed one too). Returns the panes whose type moved, for their pages to be measured again.
 */
export function paintFrame(doc: Document, state: LookState, env: Omit<LookContext, 'kind' | 'path' | 'width'>, panes: readonly PaneInput[], over: Overlay): ReadonlySet<HTMLElement> {
  const root = doc.documentElement;
  const win = resolveWindow(state, { ...env, ...(over.view ? { scheme: over.view } : {}), width: root.clientWidth });
  paintEl(root, win);
  const moved = new Set<HTMLElement>();
  const variant = win.scheme === 'night' ? 'dark' : 'light';
  if (root.getAttribute('data-marxy-variant') !== variant) applyVariant(variant, doc);
  for (const pane of panes) if (paintEl(pane.host, resolvePane(state, env, pane, win.scheme, over))) moved.add(pane.host);
  return moved;
}
