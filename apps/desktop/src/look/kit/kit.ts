// Look while it is open: one session and one page behind both its panels, however many of them are drawn (the looks in the
// drawer, the dials in the Side, or both in one place). The first panel to join opens it and the last to leave closes it: the
// live change is kept, and whatever the page or the window was only being shown ends. It paints through the look painter,
// which writes nothing, and changes the looks through the session, which does.
import { COLUMN_PLACES, lookById, merged, pointRule, resolve, rulesOf, saveAs, schemeOf, setLook, setMode, shownScheme, type ColumnPlace, type LookContext, type LookState, type Resolved, type Scheme } from '@marxy/theme';
import { fitPageOf, type FitSubject, isAppPage, SPECIMEN_PAGE } from '../../document/page-address.ts';
import type { KitContext } from '../../kits/context.ts';
import { notify } from '../../notices/index.ts';
import { COLUMN_ATTRIBUTE } from '../../theme/reader-config.ts';
import { lookContext } from '../painted.ts';
import type { LookPainter } from '../paint.ts';
import { createLookSession } from '../session.ts';
import { flushLooks, lookState, looksOn, onLookChange } from '../store.ts';
import { themeLookId } from '../theme-look.ts';
import type { LookCtx, SectionId } from './context.ts';
import { mountMeasureEdge } from './measure-edge.ts';
import { mountSeeing } from './seeing.ts';

interface Open {
  readonly ctx: LookCtx;
  count: number;
  close(): void;
}

const open = new WeakMap<LookPainter, Open>();

/** Joins Look over `painter`'s window, opening it if this is the first panel. `leave` is called once, when the panel goes. */
export function joinLook(painter: LookPainter, kit: KitContext): { readonly ctx: LookCtx; leave(): void } {
  let o = open.get(painter);
  if (!o) {
    o = openLook(painter, kit);
    open.set(painter, o);
  }
  const here = o;
  here.count += 1;
  let left = false;
  return {
    ctx: here.ctx,
    leave() {
      if (left) return;
      left = true;
      here.count -= 1;
      if (here.count > 0) return;
      open.delete(painter);
      here.close();
    },
  };
}

function openLook(painter: LookPainter, kit: KitContext): Open {
  const listeners = new Set<() => void>();
  let viewed: Scheme | null = null;
  /** The scheme on screen when a view began while the theme painted the page: nothing else remembers it. */
  let under: Scheme | null = null;
  let triedId: string | null = null;
  let beforeOn = false;
  /** The pane a preview is on: it goes with the focus moving to another. */
  let shownOn: HTMLElement | null = null;
  let openSection: SectionId | null = 'tone';
  /** The looks at the top of the dials, until the drawer shows them again. */
  let foldedNow = false;
  let resolvedNow: Resolved | null = null;
  /** The document last on the page: Fit opened from the specimen is for it. */
  let lastDoc: FitSubject | null = null;

  const session = createLookSession({
    path: painter.page().context.path ?? '',
    worn: () => (viewed !== null ? under : null),
    changed: paintLive,
    firstChange: () => notify({ kind: 'done', text: 'Looks are on: your changes are kept in look.toml', fades: true }),
  });

  /** The live change on the page at once: what the store will say, painted before it says it. */
  function paintLive(): void {
    painter.live(session.live() ? (looksOn() ? session.state() : session.seeded(session.state())) : null);
  }

  const env = () => lookContext();
  const decided = (): Scheme => (looksOn() ? schemeOf(session.state(), env()) : session.onScreen());
  const scheme = (): Scheme => viewed ?? decided();
  const unset = (): boolean => painter.page().unset;
  const page = (): LookContext => (unset() ? { ...env(), kind: null, path: '', width: 900 } : painter.page().context);
  const editId = (): string => session.editId(page(), scheme());
  const resolved = (): Resolved => {
    if (resolvedNow) return resolvedNow;
    // While the theme paints the page it wears the theme's own look: no rule of the looks applies yet.
    const own = themeLookId();
    resolvedNow = resolve(session.state(), page(), own ? { id: own, scheme: scheme() } : { scheme: scheme() });
    return resolvedNow;
  };
  const byRule = (): { readonly id: string; readonly label: string } | null => {
    const id = looksOn() ? resolved().why[0]?.rule : undefined;
    const rule = id ? rulesOf(session.state()).find((r) => r.id === id) : undefined;
    return rule ? { id: rule.id, label: rule.label } : null;
  };

  /** The document on the page now; null for a page of the app's own, and for a picture, which keeps its own look. */
  function docNow(): FitSubject | null {
    const { path, kind } = page();
    return path && !isAppPage(path) ? { path, kind: kind ?? null } : null;
  }

  function tell(): void {
    lastDoc = docNow() ?? lastDoc;
    resolvedNow = null;
    for (const cb of [...listeners]) cb();
  }

  /** What the page is shown in place of what it wears: Before over a look tried. */
  function preview(): void {
    const host = painter.page().host;
    if (shownOn && shownOn !== host) painter.preview(shownOn, null);
    shownOn = beforeOn || triedId !== null ? host : null;
    const found = session.found();
    if (beforeOn) painter.preview(host, found.theme ? { state: found.state, id: found.id, scheme: found.scheme, theme: found.theme } : { state: found.state, scheme: found.scheme });
    else if (triedId !== null) painter.preview(host, { id: triedId, scheme: shownScheme(lookById(session.state(), triedId)) });
    else painter.preview(host, null);
  }

  /** Whatever the page was only being shown ends, before a change is made to what it wears. */
  function settle(): void {
    if (!beforeOn && triedId === null) return;
    beforeOn = false;
    triedId = null;
    preview();
  }

  const ctx: LookCtx = {
    scheme,
    see(s) {
      const to = decided();
      if (viewed === null) under = to;
      const next = s === null || s === to ? null : s;
      if (next === viewed) return;
      viewed = next;
      if (next === null) under = null;
      painter.view(next);
    },
    state: session.state,
    editId,
    look: () => merged(session.state(), editId()),
    own: (key) => lookById(session.state(), editId())[key as keyof ReturnType<typeof lookById>] as never,
    set(key, value) {
      const id = editId();
      settle();
      session.set(key, value, id);
      resolvedNow = null;
    },
    reset(key) {
      settle();
      session.reset(key, editId);
    },
    apply(next, more) {
      settle();
      session.apply(next, more);
    },
    page,
    resolved,
    unset,
    byRule,
    worn: () => (looksOn() ? lookState().id : themeLookId()),
    tryOn(id) {
      // The look the page already wears, as it is seen now, is nothing to try.
      const same = id !== null && !unset() && resolved().look.id === id && resolved().scheme === shownScheme(lookById(session.state(), id));
      const to = same ? null : id;
      if (to === triedId) return;
      triedId = to;
      if (!beforeOn) preview();
    },
    tried: () => triedId,
    before(on) {
      if (on === beforeOn) return;
      beforeOn = on;
      preview();
    },
    isBefore: () => beforeOn,
    seeing: () => {
      if (beforeOn) return { kind: 'before' };
      if (triedId !== null) return { kind: 'look', name: lookById(session.state(), triedId).name };
      return viewed !== null ? { kind: 'scheme', scheme: viewed } : null;
    },
    endSeeing() {
      if (beforeOn) ctx.before(false);
      else if (triedId !== null) ctx.tryOn(null);
      else if (viewed !== null) ctx.see(null);
      else return false;
      return true;
    },
    wear(id) {
      beforeOn = false;
      triedId = null;
      ctx.see(null);
      session.commit();
      // A look chosen is seen as chosen: a dark one turns the window dark and a light one light, whatever the hour.
      const look = lookById(lookState(), id);
      session.choose(setMode(setLook(lookState(), id), shownScheme(look)));
      preview();
    },
    save(name, tweaks) {
      settle();
      session.commit();
      const rule = byRule();
      const base = looksOn() ? lookState() : session.seeded(lookState());
      const { state: next, look } = saveAs({ ...base, id: editId() }, name, tweaks);
      const kept: LookState = rule ? pointRule({ ...next, id: base.id }, rule.id, look.id) : next;
      session.apply(kept, { mine: look.id });
      const said = rule ? rulesOf(kept).find((r) => r.id === rule.id)?.label : undefined;
      return { look, said: `${look.name} is a theme of your own now, kept in looks/${look.id}.look.toml${said ? ` · ${said}` : ''}` };
    },
    revert() {
      settle();
      ctx.see(null);
      session.revert();
    },
    moved: session.moved,
    onPaint(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    column() {
      const place = document.documentElement.getAttribute(COLUMN_ATTRIBUTE);
      return (COLUMN_PLACES as readonly (string | null)[]).includes(place) ? (place as ColumnPlace) : 'offset';
    },
    setColumn: (place) => kit.look.setColumn(place),
    showMeasure: (chars) => edge.hold(chars),
    say: (text) => kit.say(text),
    copy: (text, said) => kit.copy(text, said),
    ownColours: (redraw) => kit.look.ownColours(redraw),
    tabs: () => kit.look.tabs(),
    showTab: (path) => kit.look.showTab(path),
    rowMenu: (el, at) => kit.look.rowMenu(el, at),
    openPage(which) {
      settle();
      lastDoc = docNow() ?? lastDoc;
      const doc = kit.look.ownPage() ? lastDoc : docNow();
      void kit.look.openPage(which === 'fit' ? fitPageOf(doc) : SPECIMEN_PAGE);
    },
    ownPage: () => kit.look.ownPage(),
    section: () => openSection,
    setSection(id) {
      openSection = id;
    },
    folded() {
      if (kit.look.inDrawer()) foldedNow = false;
      else if (!kit.look.drawerBeside()) foldedNow = true;
      return foldedNow;
    },
    toDials: () => (kit.side.isOpen() ? kit.side.focus() : kit.look.toPage()),
    toPage: () => kit.look.toPage(),
  };

  const edge = mountMeasureEdge(painter, ctx);
  const line = mountSeeing(painter, ctx);
  const offPaint = painter.onPaint(() => {
    // The focus went to another pane: what was shown on the last one is not carried over.
    if (shownOn && shownOn !== painter.page().host) settle();
    tell();
  });
  const offStore = onLookChange(() => {
    resolvedNow = null;
    // Committed: the store says it now.
    paintLive();
  });

  return {
    ctx,
    count: 0,
    close() {
      session.close();
      void flushLooks();
      offPaint();
      offStore();
      edge.destroy();
      line.destroy();
      listeners.clear();
      beforeOn = false;
      triedId = null;
      viewed = null;
      painter.live(null);
      painter.view(null);
      if (shownOn) painter.preview(shownOn, null);
    },
  };
}
