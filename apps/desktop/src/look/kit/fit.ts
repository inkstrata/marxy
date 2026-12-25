// Fit (`marxy:fit:<path>`), a page of the app's own: two settings of the reader's own passage side by side, and the reader
// says which is easier, as at an optician's. It tests the look its document wears, which its pane is painted with too, so
// the dials change it as they change any page. A candidate is laid over that look; nothing changes until the result is kept
// as a look of the reader's own.
import { isMarkdownPath } from '@marxy/core';
import { FACES, TONES, nearestLegible, padFromTone, toneFromPad, type FaceId, type Look, type LookTweaks, type Resolved, type Tone } from '@marxy/theme';
import { adoptRuntimeSheet } from '@marxy/theme/src/loader.ts';
import { composing, mayAct } from '../../keys/event.ts';
import { btn, el } from '../../frame/dom.ts';
import { fitSubjectOf } from '../../document/page-address.ts';
import type { KitContext } from '../../kits/context.ts';
import { fillLookPage } from '../../render/look-page.ts';
import type { AppPageHandle } from '../../viewers/app-pages.ts';
import { lookPainter } from '../paint.ts';
import { looksOn } from '../store.ts';
import css from './fit.css?inline';
import { joinLook } from './kit.ts';
import { makeLeaf, opening, ownPage, paintLeaf, type Leaf } from './leaves.ts';
import { ESSAY } from './specimens.ts';

/** Fit reads the opening of a long document: it needs a passage, not all of it. */
const PROSE_MAX = 60_000;
/** What a passage is read as. The look is tested, not this pane: at this width no rule of narrow or wide panes holds. */
const PASSAGE = { kind: 'article', path: '', width: 900 } as const;

type Key = 'size' | 'lead' | 'measure' | 'weight' | 'ink' | 'warmth' | 'face';
type Value = number | FaceId;

interface Round {
  readonly key: Key;
  readonly label: string;
  readonly q: string;
  readonly d?: number;
  readonly lo?: number;
  readonly hi?: number;
  readonly snap?: (v: number) => number;
}

const ROUNDS: readonly Round[] = [
  { key: 'size', label: 'Size', q: 'Which size is easier to read?', d: 2, lo: 14, hi: 34, snap: (v) => Math.round(v * 4) / 4 },
  { key: 'lead', label: 'Leading', q: 'Which line spacing is easier?', d: 0.12, lo: 1.2, hi: 2, snap: (v) => Math.round(v * 100) / 100 },
  { key: 'measure', label: 'Measure', q: 'Which line length is easier to follow?', d: 10, lo: 40, hi: 96, snap: Math.round },
  { key: 'weight', label: 'Weight', q: 'Which weight of text is easier to read?', d: 60, lo: 300, hi: 600, snap: (v) => Math.round(v / 5) * 5 },
  { key: 'ink', label: 'Contrast', q: 'Which contrast is easier on your eyes?', d: 3, lo: 7, hi: 21, snap: (v) => Math.round(v * 4) / 4 },
  { key: 'warmth', label: 'Page', q: 'Which page is easier to rest your eyes on?', d: 0.24, lo: 0, hi: 1, snap: (v) => Math.round(v * 1000) / 1000 },
  { key: 'face', label: 'Face', q: 'Which face is easier to read?' },
];
const FIT_FACES: readonly FaceId[] = ['sitka', 'hyper', 'palatino', 'segoe'];
const STEPS = 3;
const FINAL_STEP = ['First pair', 'Second pair', 'The final'];
const HONEST = 'This finds what feels easiest to your eye today. Comfort and reading speed are related but not the same thing, and the differences are small.';

const clamp = (x: number, a: number, b: number): number => Math.min(b, Math.max(a, x));
const r3 = (n: number): number => Math.round(n * 1000) / 1000;
const roundTone = (t: Tone): Tone => ({ l: r3(t.l), c: r3(t.c), h: Math.round(t.h) });
const trim = (n: number): string => String(Number(n.toFixed(2)));

function nearestTone(t: Tone): string {
  let best = TONES[0]!;
  let gap = Infinity;
  for (const n of TONES) {
    const a = padFromTone(n);
    const b = padFromTone(t);
    const g = Math.hypot(a.x - b.x, a.y - b.y);
    if (g < gap) [best, gap] = [n, g];
  }
  return best.name;
}

/** Where the test stands: everything Backspace returns to. */
interface Step {
  r: number;
  c: number;
  d: number;
  n: number;
  pair: [Value, Value];
  flip: boolean;
  ko: { m: number; win: FaceId[] } | null;
  set: LookTweaks;
  done: boolean;
}

/** Draws the eye test for the document its address names into its page's column. Kept or left, the pane goes back a step. */
export async function mountFit(host: HTMLElement, kit: KitContext, address: string): Promise<AppPageHandle | undefined> {
  const painter = lookPainter();
  if (!painter) return undefined;
  const doc = fitSubjectOf(address);
  const own = doc && isMarkdownPath(doc.path) ? await kit.textOf(doc.path) : null;
  const text = own?.trim() ? opening(own, PROSE_MAX) : ESSAY;
  const pane = host.closest<HTMLElement>('.marxy-pane');
  if (!pane) return undefined;
  adoptRuntimeSheet(document, 'marxy-lk-fit-style', css);
  /** The passage in the look the page wears now, with `laid` over the reader's changes to it. */
  const trial = (laid: LookTweaks): Resolved => painter.trial(pane, PASSAGE, laid);
  const toneKeyOf = (r: Resolved): 'night' | 'day' => (r.scheme === 'night' ? 'night' : 'day');
  const inkKeyOf = (r: Resolved): 'inkNight' | 'ink' => (r.scheme === 'night' ? 'inkNight' : 'ink');

  const keyOf = (k: Key, base: Resolved): keyof LookTweaks => (k === 'ink' ? inkKeyOf(base) : k === 'warmth' ? toneKeyOf(base) : k);
  const toneAt = (x: number, base: Resolved): Tone => {
    const own = base.look[toneKeyOf(base)];
    const t = toneFromPad(x, padFromTone(own).y);
    // On the look's own side of the pad the tone keeps its hue: Console's green stays green, not the pad's blue-grey.
    return (t.h === 250) === (own.h > 150 && own.h < 330) ? { ...t, h: own.h } : t;
  };
  const valueOf = (k: Key, v: Value, base: Resolved): LookTweaks[keyof LookTweaks] =>
    k === 'warmth' ? roundTone(nearestLegible(toneAt(v as number, base))) : (v as never);
  const current = (rd: Round, set: LookTweaks): number => {
    const r = trial(set);
    if (rd.key === 'warmth') return padFromTone(r.look[toneKeyOf(r)]).x;
    if (rd.key === 'ink') return r.look[inkKeyOf(r)];
    return r.look[rd.key as 'size' | 'lead' | 'measure' | 'weight'];
  };
  /** `v` as the answer to `rd`, over the answers so far. */
  const laid = (set: LookTweaks, rd: Round, v: Value, base: Resolved): LookTweaks => ({ ...set, [keyOf(rd.key, base)]: valueOf(rd.key, v, base) });
  const say = (rd: Round, lk: Look, base: Resolved): string => {
    switch (rd.key) {
      case 'size':
        return `${trim(lk.size)} px`;
      case 'lead':
        return lk.lead.toFixed(2);
      case 'measure':
        return `${lk.measure} characters`;
      case 'weight':
        return String(lk.weight);
      case 'ink':
        return `${lk[inkKeyOf(base)].toFixed(1)} : 1`;
      case 'warmth':
        return `near ${nearestTone(lk[toneKeyOf(base)])}`;
      case 'face':
        return FACES[lk.face].name;
    }
  };

  let st: Step = { r: 0, c: 0, d: 0, n: 0, pair: [0, 0], flip: false, ko: null, set: {}, done: false };
  const hist: string[] = [];

  function makePair(rd: Round): void {
    const snap = rd.snap!;
    st.pair = [snap(clamp(st.c - st.d, rd.lo!, rd.hi!)), snap(clamp(st.c + st.d, rd.lo!, rd.hi!))];
  }
  function startRound(): void {
    const rd = ROUNDS[st.r]!;
    if (rd.key === 'face') {
      st.ko = { m: 0, win: [] };
      st.pair = [FIT_FACES[0]!, FIT_FACES[1]!];
    } else {
      st.ko = null;
      st.c = current(rd, st.set);
      st.d = rd.d!;
      st.n = 0;
      makePair(rd);
    }
    st.flip = Math.random() < 0.5;
  }
  const sideValue = (i: number): Value => st.pair[(i + (st.flip ? 1 : 0)) % 2]!;
  function settle(v: Value): void {
    const rd = ROUNDS[st.r]!;
    st.set = laid(st.set, rd, v, trial({}));
    st.r++;
    if (st.r >= ROUNDS.length) st.done = true;
    else startRound();
    draw();
  }
  function choose(i: number): void {
    if (st.done) return;
    hist.push(JSON.stringify(st));
    const rd = ROUNDS[st.r]!;
    const v = sideValue(i);
    if (rd.key === 'face') {
      const ko = st.ko!;
      ko.win.push(v as FaceId);
      ko.m++;
      if (ko.m === 1) st.pair = [FIT_FACES[2]!, FIT_FACES[3]!];
      else if (ko.m === 2) st.pair = [ko.win[0]!, ko.win[1]!];
      else return settle(v);
    } else {
      st.c = v as number;
      st.n++;
      st.d /= 2;
      if (st.n >= STEPS) return settle(v);
      makePair(rd);
    }
    st.flip = Math.random() < 0.5;
    draw();
  }
  function same(): void {
    if (st.done) return;
    hist.push(JSON.stringify(st));
    const rd = ROUNDS[st.r]!;
    settle(rd.key === 'face' ? trial({}).look.face : rd.snap!(((st.pair[0] as number) + (st.pair[1] as number)) / 2));
  }
  function back(): void {
    const prev = hist.pop();
    if (!prev) {
      kit.say('This is the first comparison');
      return;
    }
    st = JSON.parse(prev) as Step;
    draw();
    root.focus();
  }

  // ---- the DOM ------------------------------------------------------------------------------------------------------
  const root = el('div', 'marxy-lk-fit');
  root.tabIndex = -1;
  root.setAttribute('role', 'region');
  root.setAttribute('aria-label', 'Fit: an eye test');
  const dots = el('div', 'marxy-lk-fit-dots');
  dots.setAttribute('aria-hidden', 'true');
  for (const rd of ROUNDS) {
    const d = el('span', 'marxy-lk-fit-dot');
    d.title = rd.label;
    dots.append(d);
  }
  const question = el('div', 'marxy-lk-fit-q');
  question.setAttribute('aria-live', 'polite');
  const stepLine = el('div', 'marxy-lk-fit-step');
  const head = el('div', 'marxy-lk-fit-head');
  head.append(el('div', 'marxy-lk-fit-name', 'Fit'), dots, question, el('span', 'marxy-lk-fit-sp'), stepLine);

  const pair = el('div', 'marxy-lk-fit-pair');
  const leaves: Leaf[] = [];
  const sides: HTMLElement[] = [];
  for (const i of [0, 1]) {
    const side = el('div', 'marxy-lk-fit-side');
    side.setAttribute('role', 'button');
    side.setAttribute('aria-label', `This one (${i + 1})`);
    side.title = `This one (${i + 1})`;
    const paper = el('div', 'marxy-lk-fit-paper');
    const leaf = makeLeaf('prose', text);
    paper.append(leaf.el);
    side.append(el('span', 'marxy-lk-fit-num', String(i + 1)), paper);
    side.addEventListener('click', () => choose(i));
    pair.append(side);
    leaves.push(leaf);
    sides.push(side);
  }

  const sumLeaf = makeLeaf('prose', text);
  const sumPaper = el('div', 'marxy-lk-fit-paper marxy-lk-fit-specimen');
  sumPaper.append(sumLeaf.el);
  const values = el('dl', 'marxy-lk-fit-values');
  const name = el('input', 'marxy-lk-input marxy-lk-fit-input');
  name.type = 'text';
  name.value = 'By eye';
  name.spellcheck = false;
  name.setAttribute('aria-label', 'A name for the look');
  const nameRow = el('label', 'marxy-lk-fit-label', 'Keep it as a look of mine, called');
  nameRow.append(name);
  const keepBtn = btn('marxy-btn', 'Keep it as a look of mine', () => void keep());
  keepBtn.setAttribute('data-marxy-primary', '');
  const leaveBtn = btn('marxy-btn', 'Leave things as they were', () => void leave());
  const btns = el('div', 'marxy-lk-fit-btns');
  btns.append(keepBtn, leaveBtn);
  const aside = el('div', 'marxy-lk-fit-aside');
  aside.append(el('div', 'marxy-lk-h', 'What suits your eye today'), values, el('p', 'marxy-lk-fit-honest', HONEST), nameRow, btns);
  const summary = el('div', 'marxy-lk-fit-summary');
  summary.append(sumPaper, aside);
  summary.hidden = true;

  const foot = el('div', 'marxy-lk-fit-foot');
  root.append(head, pair, summary, foot);
  const stage = ownPage();
  stage.append(root);
  host.replaceChildren(stage);

  const kbd = (k: string): HTMLElement => el('kbd', 'marxy-lk-fit-key', k);
  const hint = (...parts: (string | HTMLElement)[]): HTMLElement => {
    const s = el('span', 'marxy-lk-fit-hint');
    // scale: one hint's words
    s.append(...parts);
    return s;
  };

  // The passage: the document's own first few paragraphs, the same in each leaf.
  function passage(leaf: Leaf, n: number): void {
    const ps = [...leaf.article.querySelectorAll<HTMLElement>(':scope > p')];
    const long = ps.filter((p) => (p.textContent ?? '').trim().length > 140);
    const keep = (long.length >= 2 ? long : ps).slice(0, n);
    // scale: at most four paragraphs
    if (keep.length) leaf.article.replaceChildren(...keep);
  }
  const all = [...leaves, sumLeaf];
  void Promise.all(all.map((l) => l.ready)).then(async () => {
    // A document with no paragraph (a table, a list of links) is no passage to read: the essay stands in for it.
    if (!sumLeaf.article.querySelector(':scope > p')) await Promise.all(all.map((l) => fillLookPage(l.article, ESSAY)));
    for (const l of leaves) passage(l, 4);
    passage(sumLeaf, 2);
  });

  // Side by side when the widest candidate this round sets at full size in half the stage; else one above the other.
  function layoutFor(rd: Round, base: Resolved): 'side' | 'stack' {
    const w = pair.clientWidth || stage.clientWidth;
    const cands: Value[] = rd.key === 'face' ? [...FIT_FACES] : [rd.snap!(clamp(st.c + st.d * 1.75, rd.lo!, rd.hi!))];
    let need = 0;
    for (const c of cands) need = Math.max(need, trial(laid(st.set, rd, c, base)).facts.measure);
    return need + 64 <= (w - 16) / 2 ? 'side' : 'stack';
  }
  /** Each leaf as large as the paper it lies on: every read, then every write. */
  function fitLeaves(which: readonly Leaf[]): void {
    // scale: two leaves at most, read together before any is written
    const sizes = which.map((l) => [l.el.parentElement!.clientWidth, l.el.parentElement!.clientHeight] as const);
    which.forEach((l, i) => {
      l.el.style.width = `${sizes[i]![0]}px`;
      l.el.style.height = `${sizes[i]![1]}px`;
    });
  }

  /** What shows now, painted from the look as it stands: after an answer, and whenever the look under the test moves. */
  function paint(): void {
    const base = trial({});
    if (st.done) {
      const now = trial(st.set);
      const rows: HTMLElement[] = [];
      for (const rd of ROUNDS) {
        const a = say(rd, now.look, base);
        const b = say(rd, base.look, base);
        const dd = el('dd', '', a);
        dd.append(el('small', '', a === b ? 'as before' : `was ${b}`));
        rows.push(el('dt', '', rd.label), dd);
      }
      // scale: seven rounds, two boxes each
      values.replaceChildren(...rows);
      paintLeaf(sumLeaf, now);
      return fitLeaves([sumLeaf]);
    }
    const rd = ROUNDS[st.r]!;
    pair.classList.toggle('marxy-lk-fit-stack', layoutFor(rd, base) === 'stack');
    leaves.forEach((leaf, i) => paintLeaf(leaf, trial(laid(st.set, rd, sideValue(i), base))));
    fitLeaves(leaves);
  }
  function draw(): void {
    [...dots.children].forEach((d, i) => {
      d.classList.toggle('marxy-lk-fit-dot-done', st.done || i < st.r);
      d.toggleAttribute('aria-current', !st.done && i === st.r);
    });
    if (st.done) return drawSummary();
    summary.hidden = true;
    pair.hidden = false;
    const rd = ROUNDS[st.r]!;
    question.textContent = rd.q;
    stepLine.textContent = rd.key === 'face' ? FINAL_STEP[st.ko!.m]! : `Comparison ${st.n + 1} of ${STEPS}`;
    foot.replaceChildren(
      hint(kbd('1'), ' or ', kbd('2'), ' the easier one, or click it'),
      hint(kbd('Space'), ' no difference'),
      hint(kbd('Backspace'), ' back a step'),
      hint(kbd('Esc'), ' leave, changing nothing'),
    );
    paint();
    for (const leaf of leaves) leaf.scroller.scrollTop = 0;
  }
  function drawSummary(): void {
    pair.hidden = true;
    summary.hidden = false;
    question.textContent = 'What suits your eye today';
    stepLine.textContent = 'Nothing has changed yet';
    foot.replaceChildren(hint(kbd('Enter'), ' keep it as a look of mine'), hint(kbd('Backspace'), ' back a step'), hint(kbd('Esc'), ' leave things as they were'));
    paint();
    sumLeaf.scroller.scrollTop = 0;
    name.focus();
    name.select();
  }

  let gone = false;
  let going = false;
  /** The step before Fit comes back; with none, the tab closes. */
  async function leave(): Promise<void> {
    if (going) return;
    going = true;
    // From a text field Back would be the field's.
    root.focus();
    await kit.run('nav.back');
    if (!gone) await kit.run('tab.close');
    going = false;
  }
  async function keep(): Promise<void> {
    if (!st.done || going) return;
    const turnsOn = !looksOn();
    // Look's own way of keeping a look, whether its panels are open or not: the page wears the document's look, so a rule
    // that gave it takes the new one.
    const look = joinLook(painter!, kit);
    const { said } = look.ctx.save(name.value.trim() || 'By eye', { ...look.ctx.state().tweaks[look.ctx.editId()], ...st.set });
    look.leave();
    await leave();
    // Said on the page that stays: going back clears what was said on this one.
    kit.say(turnsOn ? `${said} · looks are on now` : said);
  }

  const typing = (t: EventTarget | null): boolean => t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement;
  // The field is typed in, and hands on the two keys that end the test.
  name.addEventListener('keydown', (e) => {
    if (composing(e) || !mayAct(e) || (e.key !== 'Enter' && e.key !== 'Escape')) return;
    e.preventDefault();
    e.stopPropagation();
    void (e.key === 'Enter' ? keep() : leave());
  });
  function key(e: KeyboardEvent): boolean {
    // The pane's keys, not those of a control in its head or in a panel beside it.
    const t = e.target;
    if (composing(e) || !(t instanceof Node) || !(t.contains(root) || root.contains(t))) return false;
    if (!mayAct(e, { repeats: true })) return false;
    if (e.key === 'Escape') {
      if (mayAct(e)) void leave();
      return true;
    }
    if (st.done) {
      if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) {
        if (mayAct(e)) void keep();
        return true;
      }
      if (e.key === 'Backspace' && !typing(e.target)) {
        back();
        return true;
      }
      return false;
    }
    // An answer is given once however long its key is held: the next round waits for the next press.
    if (e.key === '1' || e.key === '2') {
      if (mayAct(e)) choose(Number(e.key) - 1);
      return true;
    }
    if (e.key === ' ') {
      if (mayAct(e)) same();
      return true;
    }
    if (e.key === 'Backspace') {
      back();
      return true;
    }
    return false;
  }
  const resize = new ResizeObserver(() => {
    paint();
  });
  resize.observe(root);

  startRound();
  draw();
  const off = painter.onPaint(paint);
  root.focus({ preventScroll: true });
  return {
    subject: () => null,
    key,
    destroy() {
      gone = true;
      off();
      resize.disconnect();
    },
  };
}
