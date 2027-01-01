// The floor: a file with no reading opens as a card of what is known about it, with every byte beside
// it. Read is the card and the hex view; Source is the hex view alone, as for any file that is not text. Finding no
// reading is not a guess, so the head is quiet. The ways out are a bar at the card's top: Open, Reveal, Copy path.
import { firstBytes } from '@marxy/core/src/viewer/bytes.ts';
import { basename, dirname } from '@marxy/core/src/index-model/paths.ts';

import type { ImageFacts } from '@marxy/shell-api';
import type { AppShell } from '../app-types.ts';
import { appHandle } from '../commands/app-handle.ts';
import { el, factRow } from '../frame/dom.ts';
import { notify } from '../notices/index.ts';
import { canHandOver, FILE_COMMANDS, handOver as handTo, osOf, revealWords } from '../files/commands.ts';
import { fileEnvOf } from '../files/env-of.ts';
import { entryLine, heldEntry, isArchiveEntry } from '../document/entries.ts';
import { byteCard, factsCard, readingCard } from './cards.ts';
import { dateWords, isProgramFile, readsAsWords, sizeLine, sourceWords, verdictWords, whyLines, type ViewedFile } from './file.ts';
import { asItIs } from './exports.ts';
import { nextViewerId } from './signal.ts';
import { createHexView, type HexView } from './hex.ts';
import type { PaneViewer, ViewerPlace, ViewMode } from './types.ts';
import { NO_READING, noReadingFor, sizeTitle, sizeWords } from '@marxy/core';

/** One thing a file says of itself, as the card shows it; times and sizes are worded by the card. */
export interface AboutRow {
  readonly label: string;
  readonly value: string;
  /** A quieter line under the value. */
  readonly note?: string;
  readonly time?: number;
  readonly size?: number;
}

/** What a file says of itself, read from its bytes and shown above its own facts: a shortcut's target, a program's claims. */
export interface CardAbout {
  /** "A Windows shortcut", "A Windows program". */
  readonly kicker: string;
  readonly rows: readonly AboutRow[];
  /** The line under the actions: what the app does and never does with it. */
  readonly note: string;
  /** What the Reading card says it is shown as. */
  readonly shownAs: string;
  /** No byte of the file is drawn by Read, its why list, its Facts or Metadata (a file that holds a private key); Source still shows the file. */
  readonly hideBytes?: boolean;
  /** No hex beside the card, for a file whose Source is its own text (a PEM). */
  readonly noHex?: boolean;
  /** Why it is shown as it is, in place of what its head says; for a card whose first bytes are not shown. */
  readonly reasons?: readonly string[];
}

/** The card's rows for what a file says, as text that can be selected and copied. */
export function aboutRows(rows: readonly AboutRow[]): HTMLElement[] {
  return rows.map((r) => {
    const value = r.size !== undefined ? sizeWords(r.size) : r.time !== undefined ? dateWords(r.time) : r.value;
    const tip = r.size !== undefined ? sizeTitle(r.size) : undefined;
    if (!r.note) return factRow(r.label, value, tip);
    const v = el('span');
    v.append(value, el('br'), el('span', 'marxy-fact-quiet', r.note));
    return factRow(r.label, v);
  });
}

export interface CardOptions {
  readonly shell: AppShell;
  readonly file: ViewedFile;
  /** An image this system cannot draw: its facts say what it is and why (`show: "none"`). */
  readonly facts?: ImageFacts | null;
  /** What the kicker says in place of the image card's own, when the system draws the format but not this file. */
  readonly kicker?: string;
  /** What the file says of itself (a shortcut, a program), shown above the file's own facts. */
  readonly about?: CardAbout;
  /** The card is shown in place of a page the reader turned away from: the way back to it. */
  readonly back?: { readonly words: string; run(): void };
  /** Why the page its row names could not be made (an archive the shell does not list), said under the kicker. */
  readonly why?: { readonly kicker: string; readonly line: string };
  /** Where the reader was in the page this one replaces (the file changed on disk). */
  readonly place?: ViewerPlace;
  /** What the verdict line says, when the bytes say more than the row does ("Encrypted database, probably"). */
  readonly kind?: string;
  /** Where that verdict came from, when the file's name and head do not say it. */
  readonly source?: string;
  /** The one sentence under the verdict, in place of "Marxy has no reading for it.". */
  readonly say?: string;
  /** Why it is shown as it is, in place of what its head and name say. */
  readonly reasons?: readonly string[];
  /** The reader chose to read the file as its bytes (Read as): the card names what the app would read it as instead. */
  readonly chosen?: boolean;
}

/** What a card says when the reader chose the bytes: whose choice it was, and the key that undoes it. */
function chosenLine(readsAs: string | null): string {
  return readsAs ? `it reads as ${readsAs}. r reads it another way.` : 'r reads it another way.';
}


/**
 * The ways out of a page that cannot show the file as the reader may want it: Open (the system's default app), Reveal
 * (its folder) and Copy path, in that order, short words with the whole action as the tooltip; what the shell cannot do is left out. One bar for every card,
 * so the buttons are in the same place on each.
 */
export function fileActions(
  shell: AppShell,
  path: string,
  pane: () => HTMLElement | undefined,
  o: { readonly program?: boolean } = {},
): HTMLElement {
  const acts = el('div', 'marxy-fcard-acts');
  acts.setAttribute('role', 'toolbar');
  acts.setAttribute('aria-label', 'File');
  const button = (words: string, title: string, run: () => void): HTMLButtonElement => {
    const b = el('button', 'marxy-btn', words);
    b.type = 'button';
    b.title = title;
    b.addEventListener('click', run);
    return b;
  };
  const open = button('Open', o.program ? 'A program: Marxy does not start programs. Reveal shows it in its folder.' : 'Open in the default app', () => void handOver(shell, path, 'open', pane()));
  open.setAttribute('data-marxy-primary', '');
  open.disabled = !!o.program;
  const reveal = button('Reveal', revealWords(osOf(typeof navigator === 'undefined' ? '' : navigator.platform)), () => void handOver(shell, path, 'reveal', pane()));
  const copy = button('Copy path', 'Copy its full path', () => {
    // The file menu's Copy path, on this file.
    const handle = appHandle();
    if (handle) FILE_COMMANDS.copyPath.run({ path }, fileEnvOf(handle));
  });
  if (canHandOver(shell, 'open')) acts.append(open);
  if (canHandOver(shell, 'reveal')) acts.append(reveal);
  acts.append(copy);
  return acts;
}

/** The card's actions: the file handed to the system (files/commands.ts), what it says said in the card's pane. */
export function handOver(shell: AppShell, path: string, how: 'open' | 'reveal', pane: HTMLElement | undefined): Promise<void> {
  return handTo(shell, path, how, (text, kind) => notify({ kind, text }, { pane }));
}

/** The card itself, for Read: the file's facts, why it has no reading, its first bytes, and the ways out. */
export function fileCardElement(o: CardOptions, pane: () => HTMLElement | undefined): HTMLElement {
  const { file, shell } = o;
  const facts = o.facts ?? null;
  const card = el('div', 'marxy-fcard');
  const name = basename(file.path);
  const entry = isArchiveEntry(file.path) ? heldEntry(file.path) : null;
  // A file the app reads, shown as its bytes because the reader chose so: none of the unknown-file reasons are true of it.
  const readsAs = o.chosen ? readsAsWords(file) : null;
  const kicker = o.chosen ? 'Read as bytes' : facts ? (o.kicker ?? 'An image this system cannot draw') : o.about ? o.about.kicker : (o.why?.kicker ?? NO_READING);
  const where = entry ? `in ${basename(entry.archive)}, held in memory` : `${dirname(file.path)}/`;
  card.append(el('p', 'marxy-fcard-kicker', kicker), el('h1', 'marxy-fcard-name', name), el('p', 'marxy-fcard-where', where));
  // An entry has no place on disk to hand over or show: its line says what it is instead, under the facts.
  if (!entry) card.append(fileActions(shell, file.path, pane, { program: isProgramFile(file) }));
  const facts_ = el('div', 'marxy-fcard-facts');
  // The verdict, then where it came from: reasons are one step away, behind Why?.
  const verdict = el('p', 'marxy-fcard-verdict');
  verdict.append(el('b', '', o.chosen ? 'Bytes, your choice' : (o.kind ?? verdictWords(file, facts))));
  verdict.append(' · ', o.chosen ? chosenLine(readsAs) : (o.source ?? sourceWords(file, 'card')));
  // The one sentence before the disclosure: what the card says to do or why there is nothing more.
  const say = o.chosen ? null : o.say ?? (o.why ? o.why.line : facts?.show === 'none' && facts.why ? facts.why : o.about ? null : noReadingFor('it') + '.');
  const reasons = readsAs ? [] : (o.reasons ?? o.about?.reasons ?? whyLines(file, facts)).filter((l) => l !== say);
  const note =
    o.about
      ? o.about.note
      : facts?.format === 'heic'
        ? 'Marxy only reads it. macOS draws HEIC itself, and Windows does with its HEIF and HEVC extensions; elsewhere this card is the floor.'
        : 'Marxy only reads it. The bytes beside it are exactly what is on disk.';
  const head = firstBytes(file.head);
  const first = el('span');
  first.append(el('code', 'marxy-fact-code', head.hex), el('span', 'marxy-fact-quiet', ` “${head.text}”`));
  card.append(verdict);
  if (say) card.append(el('p', 'marxy-fcard-say', say));
  if (reasons.length > 0 || (!o.about && !o.chosen)) {
    const d = el('details', 'marxy-fcard-disclose');
    const why = el('div', 'marxy-fcard-why');
    for (const line of reasons) why.append(el('span', '', line));
    d.append(el('summary', '', 'Why?'), why);
    // The closing note is said once, at the foot of the disclosure (an about card's own note stays under its facts).
    if (!o.about) d.append(el('p', 'marxy-fcard-note', note));
    card.append(d);
  }
  if (o.about) facts_.append(...aboutRows(o.about.rows));
  facts_.append(
    factRow('size', sizeLine(file), sizeTitle(file.size)),
    ...(o.about?.hideBytes ? [] : [factRow('first bytes', first)]),
    factRow('modified', dateWords(file.mtimeMs)),
    ...(file.createdMs ? [factRow('created', dateWords(file.createdMs))] : []),
  );
  if (entry) {
    card.append(facts_, el('p', 'marxy-fcard-note', entryLine(entry)));
    return card;
  }
  card.append(facts_);
  if (o.about) card.append(el('p', 'marxy-fcard-note', note));
  if (o.back) {
    const p = el('p', 'marxy-fcard-note');
    const b = el('button', 'marxy-linkish', o.back.words);
    b.type = 'button';
    b.addEventListener('click', () => o.back?.run());
    p.append(b);
    card.append(p);
  }
  return card;
}

export function createCardViewer(o: CardOptions): PaneViewer {
  const { file, shell } = o;
  const facts = o.facts ?? null;
  let hex: HexView | null = null;
  let host: HTMLElement | null = null;
  let page: HTMLElement | null = null;
  let mode: ViewMode = 'rendered';
  const id = nextViewerId();
  const pane = (): HTMLElement | undefined => host?.closest<HTMLElement>('section.marxy-pane') ?? undefined;
  const ensureHex = (): HexView => (hex ??= createHexView(file, (offset, length) => shell.readRange(file.path, offset, length)));
  if (o.place?.hex) ensureHex().restore(o.place.hex);

  function draw(): void {
    if (!host) return;
    const view = ensureHex();
    if (mode === 'source') {
      page = el('div', 'marxy-hexpage');
      page.append(view.el);
    } else {
      page = el('div', 'marxy-fcpage');
      if (o.about?.hideBytes || o.about?.noHex) page.append(fileCardElement(o, pane));
      else {
        const side = el('div', 'marxy-fchex');
        side.append(view.el);
        page.append(fileCardElement(o, pane), side);
      }
    }
    host.replaceChildren(page);
    requestAnimationFrame(() => view.draw());
  }

  const readsAs = o.chosen ? readsAsWords(file) : null;
  const reading = readingCard({
    file,
    facts: () => facts,
    shownAs: () => (readsAs ? 'its bytes, your choice' : o.about ? o.about.shownAs : facts ? 'a file card and the bytes' : 'its bytes · no reading'),
    said: readsAs ? () => `your choice: it reads as ${readsAs}` : undefined,
    other: () => o.back ?? null,
    reasons: readsAs ? () => [chosenLine(readsAs)] : o.reasons ?? o.about?.reasons ? () => (o.reasons ?? o.about?.reasons)! : undefined,
  });
  const byte = byteCard({ file, selected: () => hex?.selected() ?? null, bytesAt: (at, n) => hex?.bytesAt(at, n) ?? null });

  return {
    path: file.path,
    kind: 'card',
    group: 'bytes',
    binary: true,
    bytesHidden: !!o.about?.hideBytes,
    owns: () => true,
    show(m, into) {
      mode = m;
      host = into;
      into.setAttribute('data-marxy-viewer', 'card');
      draw();
    },
    hide() {
      host = null;
    },
    cards: () => ({ reading, facts: factsCard(file, !!o.about?.hideBytes) }),
    passing: () => [byte],
    headSay: () => null,
    key(e) {
      return o.about?.hideBytes && mode === 'rendered' ? false : (hex?.key(e) ?? false);
    },
    panelKey: () => `${id}:${mode}:${hex?.selected() ?? ''}`,
    place: () => ({ hex: hex?.place() }),
    land(at) {
      ensureHex().restore({ selected: at, top: null });
      return mode;
    },
    exports: () => [asItIs(shell, file, 'file')],
    parts: (m) => (o.about?.hideBytes && m === 'rendered' ? null : ensureHex().parts()),
    destroy() {
      hex?.destroy();
      hex = null;
      page?.remove();
      host = null;
    },
  };
}
