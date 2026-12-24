// The dials, in the Side: whose look the page wears, Day or Night, Before and Revert; why the page looks as it does, each
// reason with its rule's switch, and what it measures; then the seven sections as rows, one open at a time, a shut one
// saying in a line where it stands. The page beside is the preview: every dial changes the look it wears, live. Where the
// drawer has no room beside the Side, the looks stand at the top here.
import { FACES, LANG_PALETTES, padFromTone, resolve, rulesOf, toggleRule, TONES, type Look, type Resolved, type Scheme } from '@marxy/theme';
import { adoptRuntimeSheet } from '@marxy/theme/src/loader.ts';
import { btn, el, segmented, toggle } from '../../frame/dom.ts';
import type { KitContext } from '../../kits/context.ts';
import type { SidePanelDef } from '../../kits/context-side.ts';
import { composing, mayAct } from '../../keys/event.ts';
import { lookPainter } from '../paint.ts';
import { lookState, looksOn } from '../store.ts';
import { themeLookId } from '../theme-look.ts';
import { mountAdapts } from './adapts.ts';
import { beforeButton, holdBefore } from './before.ts';
import { howMuch, mountCode } from './code.ts';
import { mountColours, setByHand } from './colours.ts';
import type { LookCtx, LookSection, SectionId } from './context.ts';
import { syncSeg } from './controls.ts';
import { mountFile } from './file.ts';
import { joinLook } from './kit.ts';
import css from './kit.css?inline';
import { mountPage } from './page.ts';
import { mountShelf, type Shelf } from './shelf.ts';
import { hueName, mountTone } from './tone.ts';
import { mountType } from './type.ts';

const thousands = (n: number): string => Math.round(n).toLocaleString('en-GB');

interface Section {
  readonly id: SectionId;
  readonly name: string;
  readonly mount: LookSection;
  /** Where it stands, in one line, while it is shut. */
  stands(look: Look, ctx: LookCtx): string;
  /** A rule that sets this page otherwise than the section's dials, said inside it. */
  ruled?(res: Resolved): string | null;
}

const kindsRule = (res: Resolved): boolean => res.why.some((w) => w.rule === 'kinds');

function toneName(look: Look, scheme: Scheme): string {
  const t = look[scheme === 'night' ? 'night' : 'day'];
  const p = padFromTone(t);
  const near = TONES.find((n) => {
    const q = padFromTone(n);
    return Math.hypot(p.x - q.x, p.y - q.y) < 0.02;
  });
  return `${near ? `${near.name}, ` : ''}${Math.round(t.l * 100)}% light`;
}

const NIGHT: Readonly<Record<string, string>> = { system: 'night by the system', clock: 'night by the clock', day: 'always day', night: 'always night' };

const SECTIONS: readonly Section[] = [
  {
    id: 'tone',
    name: 'Tone',
    mount: mountTone,
    stands: (look, ctx) => {
      const night = ctx.scheme() === 'night';
      const hue = ((look.accent % 360) + 360) % 360;
      return `${toneName(look, ctx.scheme())} · ink ${((night && look.inkNight) || look.ink).toFixed(1)} : 1 · ${hueName(hue)} ${Math.round(hue)}°`;
    },
  },
  {
    id: 'colours',
    name: 'Colours',
    mount: mountColours,
    stands: (look, ctx) => {
      const held = ctx.resolved().moved.length;
      return `${setByHand(look, ctx) ? 'some set by hand' : look.pins ? 'as the theme drew them' : 'solved from the tone and ink'}${held > 0 ? ` · ${held} held to its floor` : ''}`;
    },
  },
  {
    id: 'type',
    name: 'Type',
    mount: mountType,
    stands: (look) => `${FACES[look.face].name} · ${look.size} px · ${look.lead.toFixed(2)} · ${look.weight}`,
    ruled: (res) => (kindsRule(res) ? `This page is set in ${res.facts.face} by the kinds rule; the face chosen here is the look’s own, for prose.` : null),
  },
  {
    id: 'page',
    name: 'Page',
    mount: mountPage,
    stands: (look) => `${look.measure} characters · ${look.para === 'indent' ? 'indented' : 'spaced'} · ${look.align === 'justify' ? 'justified' : 'ragged'} · ${look.figures === 'old' ? 'old-style' : 'lining'} figures`,
  },
  {
    id: 'code',
    name: 'Code',
    mount: mountCode,
    stands: (look) => `${howMuch(look.code)} · ${look.perLanguage === false ? 'one set for all' : `${Object.keys(LANG_PALETTES).length} languages in their own colours`}`,
  },
  {
    id: 'adapts',
    name: 'Adapts',
    mount: mountAdapts,
    stands: (_look, ctx) => `${rulesOf(ctx.state()).filter((r) => r.on).length} rules on · ${NIGHT[ctx.state().mode]}`,
  },
  {
    id: 'file',
    name: 'File',
    mount: mountFile,
    stands: (look) => (look.mine ? `looks/${look.id}.look.toml` : 'your changes, in look.toml'),
  },
];

/** The keys a panel answers, as caps with what each does. */
export function keyHints(...keys: readonly (readonly [string, string])[]): HTMLElement {
  const line = el('div', 'marxy-lk-keys');
  for (const [k, does] of keys) {
    const one = el('span', '');
    one.append(el('kbd', 'marxy-kbd', k), ` ${does}`);
    line.append(one);
  }
  return line;
}

/** The dials drawn into `host`: whoever draws them has joined Look. */
export function mountDials(host: HTMLElement, ctx: LookCtx): () => void {
  const root = el('div', 'marxy-lk-dials');
  const folded = el('div', 'marxy-lk-folded');
  const head = el('div', 'marxy-lk-head');
  const name = el('b', 'marxy-lk-head-name');
  const whose = el('span', 'marxy-lk-head-whose');
  const scheme = segmented<Scheme>('Day or night, to see it by', [['day', 'Day'], ['night', 'Night']], ctx.scheme(), (v) => ctx.see(v));
  scheme.title = 'Seen by day or by night: nothing is changed. How night is decided is under Adapts.';
  const before = btn('marxy-btn', 'Before', () => undefined);
  before.title = 'Hold it, or b: the page as Look found it';
  beforeButton(before, ctx);
  const revert = btn('marxy-btn', 'Revert', () => ctx.revert());
  revert.title = 'Every look back to how Look found it; a theme you saved stays saved';
  const names = el('div', 'marxy-lk-head-names');
  names.append(name, ' ', whose);
  const acts = el('div', 'marxy-lk-head-acts');
  acts.append(scheme, el('span', 'marxy-lk-sp'), before, revert);
  head.append(names, acts);

  const why = el('ul', 'marxy-lk-whylist');
  why.setAttribute('aria-label', 'Why this page looks as it does');
  const facts = el('dl', 'marxy-lk-facts');
  facts.setAttribute('aria-label', 'Measured');
  const credit = el('p', 'marxy-lk-credit');

  // ---- the sections -----------------------------------------------------------------------------------------------------
  const list = el('div', 'marxy-lk-sections');
  let offOpen: (() => void) | null = null;
  const drawn = SECTIONS.map((s) => {
    const b = btn('marxy-lk-section', '', () => {
      ctx.setSection(ctx.section() === s.id ? null : s.id);
      show();
    });
    const stands = el('span', 'marxy-lk-section-stands');
    b.append(el('span', 'marxy-lk-section-name', s.name), stands);
    b.dataset.marxyLkSection = s.id;
    const ruled = el('p', 'marxy-lk-ruled');
    const body = el('div', 'marxy-lk-section-body');
    body.id = `marxy-lk-${s.id}`;
    b.setAttribute('aria-controls', body.id);
    const inside = el('div', 'marxy-lk-section-inside');
    body.append(ruled, inside);
    list.append(b, body);
    return { s, b, stands, ruled, body, inside };
  });
  function show(): void {
    offOpen?.();
    offOpen = null;
    for (const d of drawn) {
      const on = ctx.section() === d.s.id;
      d.b.setAttribute('aria-expanded', String(on));
      d.body.hidden = !on;
      d.inside.replaceChildren();
      if (on) offOpen = d.s.mount(d.inside, ctx);
    }
  }

  const hints = keyHints(...(host.closest('[data-marxy-side-panel]') ? ([['b', 'before'], ['Esc', 'Look closes']] as const) : ([['b', 'before']] as const)));
  root.append(folded, head, why, credit, facts, list, hints);
  host.append(root);

  // ---- why, and what it measures ------------------------------------------------------------------------------------------
  let whySig = '';
  function drawWhy(res: Resolved): void {
    const s = ctx.state();
    const rows: { readonly text: string; readonly cls: string; readonly rule: { readonly id: string; readonly label: string; readonly on: boolean } | null }[] = res.why.map((w) => {
      const r = w.rule ? rulesOf(s).find((x) => x.id === w.rule) : undefined;
      return { text: w.text, cls: w.head ? 'marxy-lk-why-head' : '', rule: r ? { id: r.id, label: r.label, on: r.on } : null };
    });
    // While the theme paints the page it is shown as it is; a rule that will pick another look once the looks paint it is
    // said, with its switch, so the change it makes then is no surprise.
    const own = themeLookId();
    if (own && !ctx.unset()) {
      const then = resolve(s, ctx.page(), { scheme: ctx.scheme() });
      const rule = then.why[0]?.rule ? rulesOf(s).find((x) => x.id === then.why[0]!.rule) : undefined;
      if (then.look.id !== own && rule) rows.push({ text: `Once a look paints the page, this file takes ${then.look.name}: ${rule.label.charAt(0).toLowerCase()}${rule.label.slice(1)}`, cls: 'marxy-lk-why-then', rule: { id: rule.id, label: rule.label, on: rule.on } });
    }
    const sig = JSON.stringify(rows);
    if (sig === whySig) return;
    whySig = sig;
    // The switch just pressed keeps the keys through the list being drawn again, while its line is still there.
    const had = why.contains(document.activeElement) ? (document.activeElement as HTMLElement).getAttribute('aria-label') : null;
    // scale: a reason for each rule that acted
    why.replaceChildren(
      ...rows.map((r) => {
        const li = el('li', r.cls);
        li.append(el('span', '', r.text));
        if (r.rule) {
          const { id, label, on } = r.rule;
          li.append(toggle(label, on, (next) => ctx.apply(toggleRule(lookState(), id, next))));
        }
        return li;
      }),
    );
    if (had !== null) ([...why.querySelectorAll<HTMLElement>('[role="switch"]')].find((b) => b.getAttribute('aria-label') === had) ?? before).focus({ preventScroll: true });
  }

  // Always the same rows, a line each: what stands above the open section must not move it under a dial being dragged.
  let factSig = '';
  function drawFacts(res: Resolved): void {
    const f = res.facts;
    const width = ctx.page().width ?? 0;
    const rows: (readonly [string, string, string?])[] = [
      ['Size', `${f.size} px on ${f.line} px lines`],
      ['A line', f.chars ? `${f.chars} characters` : 'as the file has it'],
      ['Face', f.face],
      ['Text', `${f.contrast.toFixed(1)} : 1`, f.held ? 'the most this tone gives' : 'against 7 : 1'],
      ['Faintest', `${f.faint.toFixed(1)} : 1`, 'against 4.5 : 1'],
      ...(ctx.unset() ? [] : [['This pane', `${thousands(width)} px`] as const]),
    ];
    const sig = JSON.stringify(rows);
    if (sig === factSig) return;
    factSig = sig;
    // scale: seven facts
    facts.replaceChildren(
      ...rows.flatMap(([k, v, note]) => {
        const dd = el('dd', '', v);
        if (note) dd.append(el('small', '', note));
        return [el('dt', '', k), dd];
      }),
    );
  }

  // ---- the looks, where the drawer cannot show them -------------------------------------------------------------------------
  let shelf: Shelf | null = null;
  const inSide = host.closest('[data-marxy-side-panel]') !== null;
  function drawFolded(): void {
    const want = inSide && ctx.folded();
    folded.hidden = !want;
    if (want === (shelf !== null)) return;
    if (want) shelf = mountShelf(folded, ctx, { tab: 'natural' });
    else {
      shelf?.destroy();
      shelf = null;
    }
  }

  function whoseLook(): string {
    if (ctx.unset()) return 'on the window; this page keeps its own';
    if (ctx.byRule()) return 'on this page, by a rule';
    return looksOn() ? 'on the window and this page' : 'the theme’s own, on the window and this page';
  }

  function paint(): void {
    drawFolded();
    const res = ctx.resolved();
    const look = ctx.look();
    name.textContent = look.name;
    whose.textContent = whoseLook();
    syncSeg(scheme, ['day', 'night'], ctx.scheme());
    before.setAttribute('aria-pressed', String(ctx.isBefore()));
    revert.disabled = !ctx.moved();
    drawWhy(res);
    credit.textContent = res.look.credit ?? '';
    credit.hidden = !res.look.credit;
    drawFacts(res);
    for (const d of drawn) {
      const stands = d.s.stands(look, ctx);
      if (d.stands.textContent !== stands) d.stands.textContent = stands;
      const ruled = ctx.unset() ? 'This page keeps its own look; the dials change the window’s.' : (d.s.ruled?.(res) ?? null);
      d.ruled.hidden = ruled === null;
      d.ruled.textContent = ruled ?? '';
    }
  }

  // ---- the keys ---------------------------------------------------------------------------------------------------------------
  const buttons = drawn.map((d) => d.b);
  const onKeys = (e: KeyboardEvent): void => {
    if (composing(e) || e.defaultPrevented || !mayAct(e, { repeats: true })) return;
    const t = e.target as HTMLElement;
    const typing = t.matches('input:not([type="range"], [type="color"]), select, textarea');
    if (e.key === 'Escape') {
      // Nothing being seen: the Side gives itself back, and Look closes with it. In the drawer Look leaves as any branch does.
      if (!ctx.endSeeing()) return;
    } else if (e.key === 'Tab' && !e.shiftKey && inSide) {
      // scale: the panel's own controls, once a press of Tab
      const stops = [...root.querySelectorAll<HTMLElement>('button:not([disabled]), input, select, [tabindex="0"]')].filter((x) => x.getClientRects().length > 0);
      if (t !== stops.at(-1)) return;
      ctx.toPage();
    } else if (typing) return;
    else if (e.key === 'b') holdBefore(ctx, e);
    else {
      const i = buttons.indexOf(t as HTMLButtonElement);
      const panel = i < 0 && t.matches('[data-marxy-side-panel]');
      if (i < 0 && !panel) return;
      if (e.key === 'ArrowDown' || e.key === 'j') buttons[Math.min(buttons.length - 1, i + 1)]!.focus();
      else if (e.key === 'ArrowUp' || e.key === 'k') buttons[Math.max(0, i - 1)]!.focus();
      else if (e.key === 'l' && i >= 0 && mayAct(e)) buttons[i]!.click();
      else return;
    }
    e.preventDefault();
    e.stopPropagation();
  };
  // The panel's own box holds the keys when it is first given them: its arrows go to the rows too.
  const keys: HTMLElement = host.closest<HTMLElement>('[data-marxy-side-panel]') ?? root;
  const life = new AbortController();
  keys.addEventListener('keydown', onKeys, { capture: inSide, signal: life.signal });
  // Given the keys as a whole, the panel hands them to the looks where they stand here: they are what one comes for first.
  keys.addEventListener('focus', () => shelf?.focus(), { signal: life.signal });

  show();
  paint();
  const off = ctx.onPaint(paint);
  return () => {
    off();
    life.abort();
    offOpen?.();
    shelf?.destroy();
    root.remove();
  };
}

const panel: SidePanelDef = {
  title: 'Look',
  mount(column: HTMLElement, kit: KitContext) {
    const painter = lookPainter();
    if (!painter) return undefined;
    adoptRuntimeSheet(document, 'marxy-look-kit-style', css);
    const { ctx, leave } = joinLook(painter, kit);
    column.classList.add('marxy-lk');
    const off = mountDials(column, ctx);
    return () => {
      off();
      column.classList.remove('marxy-lk');
      // Look closes as one: the Side given back takes the looks out of the drawer too.
      kit.look.leaveDrawer();
      leave();
    };
  },
};

export default panel;
