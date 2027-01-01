// What a finding is in a report: an item, a heading or a table's row that opens with an id (`MT-02`, `B174`). One rule,
// on strings, that the page's marks (`apps/desktop/src/render/findings.ts`) and the outline's rows both ask, so they
// cannot disagree. It goes by shape and knows no word in any language: a separator or a bracket after the id is told by its
// place. The page's part reads LEAD_CHARS characters of a block, however long the block is.

import type { Document, Inline, List, ListItem, Node, Source, Table, TableCell } from '../contracts/ast.ts';
import { budget } from '../util/budget.ts';

/** How much of a block's text is looked at: the longest id, separator and tag are shorter together. */
export const LEAD_CHARS = 64;

const ID = '[A-Z]{1,8}(?:-[A-Z]{1,8}){0,2}-?\\d{1,4}[a-z]?';
const OPENS = new RegExp(`^${ID}(?!\\w)`);
const WHOLE = new RegExp(`^${ID}$`);
const TAG = /^\s*(\[[^\][\n]{1,24}\])(?!\.?\w)/;
/** A full-width colon and a long dash (Chinese writes it twice) need no space after them: the languages that use them put none. */
const SEPARATOR = /^\s?(?:\uff1a|\u2014{1,2}|[\u00b7:.\u2013-](?=\s|$))/;
/**
 * A second id after the first. After a sign (`R10 / R11`) the two are a list, whatever their letters. After a short word, a dash,
 * two hyphens or a dot they are a list or a range (`B174 and B185`, `F63 -- F70`) only when they share their letters:
 * `SEC-01 the S3 bucket is open` and `EDS-05 · CM6 on a phone` are an id and its sentence.
 */
const SECOND = new RegExp(`^(?:\\s*([,;/&+~\\u2192\\u2194])|\\s+\\p{Ll}{1,3}\\s|\\s*[\\u00b7\\u2010-\\u2015-]{1,2})\\s*(${ID})(?!\\w)`, 'u');
/** The end of a list or a range that is a number alone: `R10 / 11`, `F63 – 70: the rows left`. After a dash it is one only where the words end. */
const TO_NUMBER = /^\s*(?:\/\s*\d|[\u2010-\u2015-]{1,2}\s*\d{1,4}[a-z]?\s*(?:[:\uff1a]|$))/;
/** Stands in a block's text for what is in its line and is no text: a picture, a formula, a note's number. */
export const NOT_TEXT = '\ufffc';

const stemOf = (id: string): string => id.replace(/\d+[a-z]?$/, '');

/** Where the parts a finding opens with stand in the text they were read from; a part that is not there is empty. */
export interface Lead {
  readonly id: string;
  /** The id's letters, `REL-` of `REL-04`: what two findings of one list share. */
  readonly stem: string;
  readonly tag: string;
  readonly idStart: number;
  readonly idEnd: number;
  /** The separator with the space before it, right after the id: from `idEnd` to here. */
  readonly separatorEnd: number;
  readonly tagStart: number;
  /** Where the lead ends: past the tag, else the separator, else the id. */
  readonly end: number;
  /** Nothing is written after the id and its separator: the id is all the text there is. */
  readonly alone: boolean;
}

/**
 * The id `text` opens with and the tag or separator after it, or null when it opens with none. It is the line's own id only
 * where it ends there: a space, a tag, a separator with a space after it, or the end of the block stands next. Text that runs
 * straight on (`REL-04.1`, `F63\u2013F70`, `R10, R11:`, `TYP-04's`) belongs with it, and such a line has no id: none is cut.
 */
export function leadOf(text: string): Lead | null {
  const head = text.slice(0, LEAD_CHARS);
  const idStart = head.length - head.trimStart().length;
  const id = OPENS.exec(head.slice(idStart))?.[0];
  if (id === undefined) return null;
  const idEnd = idStart + id.length;
  // A block read no further than here does not say what stands next.
  if (text.length >= LEAD_CHARS && idEnd + 2 >= LEAD_CHARS) return null;
  const rest = head.slice(idEnd);
  const tag = TAG.exec(rest);
  const separator = tag === null ? (SEPARATOR.exec(rest)?.[0].length ?? 0) : 0;
  if (tag === null && separator === 0 && /^\S/.test(rest)) return null;
  if (TO_NUMBER.test(rest)) return null;
  const stem = stemOf(id);
  const second = SECOND.exec(rest);
  if (second !== null && (second[1] !== undefined || stemOf(second[2]!) === stem)) return null;
  const separatorEnd = idEnd + separator;
  const end = tag === null ? separatorEnd : idEnd + tag[0].length;
  return { id, stem, tag: tag?.[1] ?? '', idStart, idEnd, separatorEnd, tagStart: end - (tag?.[1]?.length ?? 0), end, alone: tag === null && text.length < LEAD_CHARS && text.slice(end).trim() === '' };
}

/** Whether `text` is an id and nothing else, as the first cell of a finding's row is. */
export const isId = (text: string): boolean => text.length <= LEAD_CHARS && WHOLE.test(text.trim());

/** Whether the items of an unordered list are findings: half of them or more open with an id, and two share its letters or one has a tag. */
export function listHasFindings(leads: readonly (Lead | null)[]): boolean {
  const stems = new Set<string>();
  let found = 0;
  let sure = false;
  for (const lead of leads) {
    if (lead === null) continue;
    found++;
    sure ||= lead.tag !== '' || stems.has(lead.stem);
    stems.add(lead.stem);
  }
  return sure && found * 2 >= leads.length;
}

/** Whether a heading of `level` is a finding: at 2 to 4, an id with a tag or a separator after it. */
export const headingIsFinding = (level: number, lead: Lead | null): lead is Lead => lead !== null && level >= 2 && level <= 4 && lead.end > lead.idEnd;

/** A cell as the rule for the sentence reads it: all its text, and the text outside its code spans. */
export interface CellText {
  readonly text: string;
  readonly plain: string;
}

const WIDE = /[\u1100-\u115f\u2e80-\u9fff\ua960-\ua97f\uac00-\ud7ff\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60\uffe0-\uffe6]/;
/** A column is of words when half its filled cells have more than this many characters of their own words. */
const WORDS = 20;
const ONLY_TAG = /^\[[^\][\n]{1,24}\]$/;

/** Characters across, up to `most`: a wide one (Chinese, Japanese, Korean) counts as two, and says as much as two. */
function across(text: string, most: number): number {
  let n = 0;
  for (let i = 0; i < text.length && n <= most; i++) n += WIDE.test(text[i]!) ? 2 : 1;
  return n;
}

/** Whether a cell says something in its own words: not in code, not in paths, not in a run as long as a file's name. */
function hasWords(cell: CellText): boolean {
  let n = 0;
  for (const [run] of cell.plain.matchAll(/\S+/g)) {
    if (run.includes('/') || (run.length > WORDS && !WIDE.test(run))) continue;
    n += across(run, WORDS) + (n > 0 ? 1 : 0);
    if (n > WORDS) return true;
  }
  return false;
}

/** Which column of a table of findings is the sentence: the first of words after the id, or -1 when there is none. `rows` are the body's. */
export function sentenceColumn(rows: readonly (readonly CellText[])[]): number {
  let width = 0;
  for (const row of rows) width = Math.max(width, row.length);
  for (let at = 1; at < width; at++) {
    let filled = 0;
    let words = 0;
    let tags = 0;
    for (const row of rows) {
      const cell = row[at];
      if (cell === undefined || cell.text.trim() === '') continue;
      filled++;
      if (ONLY_TAG.test(cell.text.trim())) tags++;
      else if (hasWords(cell)) words++;
    }
    if (filled > 0 && tags < filled && words * 2 >= filled) return at;
  }
  return -1;
}

/** A finding as a list of them would name it. */
export interface Finding {
  readonly place: 'heading' | 'list' | 'table';
  readonly id: string;
  /** Its bracket, brackets and all, or empty. */
  readonly tag: string;
  readonly sentence: string;
  readonly src: Source;
}

/** The longest sentence taken from an item that has no strong run to say where it ends. */
const SENTENCE_CHARS = 120;
/** Text of an item looked at for its sentence: a strong run of any length ends here. */
const ITEM_CHARS = 1_000;

interface Run {
  readonly text: string;
  readonly strong: boolean;
}

/** The text a block opens with, as the page shows it, to `most` characters or the first thing that is not text. */
function runsOf(inlines: readonly Inline[], most: number): Run[] {
  const out: Run[] = [];
  let n = 0;
  const take = (nodes: readonly Inline[], strong: boolean): boolean => {
    for (const node of nodes) {
      if (n >= most) return false;
      switch (node.type) {
        case 'text':
        case 'code':
          out.push({ text: node.value.slice(0, most - n), strong });
          n += node.value.length;
          break;
        case 'softBreak':
          out.push({ text: ' ', strong });
          n++;
          break;
        case 'strong':
          if (!take(node.children, true)) return false;
          break;
        case 'emphasis':
        case 'strikethrough':
        case 'link':
          if (!take(node.children, strong)) return false;
          break;
        case 'html':
          break;
        default:
          if (node.type !== 'hardBreak') out.push({ text: NOT_TEXT, strong });
          return false;
      }
    }
    return true;
  };
  take(inlines, false);
  return out;
}

const textOf = (runs: readonly Run[]): string => runs.map((run) => run.text).join('');
const clean = (text: string): string => text.replaceAll(NOT_TEXT, '').replace(/\s+/g, ' ').trim();

/** The strong run that stands first after the lead, else the text to its first full stop. */
function sentenceOf(runs: readonly Run[], lead: Lead): string {
  let skip = lead.end;
  let strong = '';
  let all = '';
  let strongEnded = false;
  for (const run of runs) {
    const text = run.text.slice(skip);
    skip = Math.max(0, skip - run.text.length);
    if (text === '') continue;
    all += text;
    if (strongEnded) continue;
    if (run.strong) strong += text;
    else if (strong.trim() !== '' || text.trim() !== '') strongEnded = true;
  }
  if (strong.trim() !== '') return clean(strong);
  const text = clean(all);
  const stop = /[.!?](?=\s|$)|[\u3002\uff01\uff1f]/.exec(text);
  return text.slice(0, Math.min(SENTENCE_CHARS, stop === null ? text.length : stop.index + 1)).trimEnd();
}

const firstInlines = (item: ListItem): readonly Inline[] => {
  const first = item.children[0];
  return item.task === undefined && first?.type === 'paragraph' ? first.children : [];
};

const cellText = (cell: TableCell | undefined): CellText => {
  let text = '';
  let plain = '';
  const todo: Node[] = [...(cell?.children ?? [])].reverse();
  while (todo.length > 0) {
    const node = todo.pop()!;
    if (node.type === 'text' || node.type === 'code') {
      const { value } = node as Node & { value: string };
      text += value;
      plain += node.type === 'text' ? value : ' ';
    } else if (node.type === 'softBreak' || node.type === 'hardBreak') {
      text += ' ';
      plain += ' ';
    } else for (let i = (node.children?.length ?? 0) - 1; i >= 0; i--) todo.push(node.children![i]!);
  }
  return { text, plain };
};

function ofList(list: List, add: (finding: Finding) => void): void {
  if (list.ordered) return;
  const leads = list.children.map((item) => leadOf(textOf(runsOf(firstInlines(item), LEAD_CHARS))));
  if (!listHasFindings(leads)) return;
  list.children.forEach((item, i) => {
    const lead = leads[i];
    if (lead) add({ place: 'list', id: lead.id, tag: lead.tag, sentence: sentenceOf(runsOf(firstInlines(item), ITEM_CHARS), lead), src: item.src });
  });
}

function ofTable(table: Table, add: (finding: Finding) => void): void {
  const body = table.children.filter((row) => !row.header);
  if (body.length === 0 || !body.every((row) => isId(cellText(row.children[0]).text))) return;
  const rows = body.map((row) => row.children.map(cellText));
  const at = sentenceColumn(rows);
  if (at < 0) return;
  rows.forEach((cells, i) => {
    const tag = cells.find((cell, column) => column > 0 && ONLY_TAG.test(cell.text.trim()))?.text.trim() ?? '';
    add({ place: 'table', id: cells[0]!.text.trim(), tag, sentence: clean(cells[at]?.text ?? ''), src: body[i]!.src });
  });
}

/** The document's first `limit` findings, in document order: its headings, the items of its lists and the rows of its tables. */
export function findingsOf(doc: Document, limit = Number.POSITIVE_INFINITY): Finding[] {
  const kept = budget(limit);
  const out: Finding[] = [];
  const add = (finding: Finding): void => {
    if (kept.take()) out.push(finding);
  };
  const todo: Node[] = [doc];
  while (todo.length > 0 && !kept.hit) {
    const node = todo.pop()!;
    if (node.type === 'heading') {
      const heading = node as Node & { level: number; children: readonly Inline[] };
      const runs = runsOf(heading.children, ITEM_CHARS);
      const lead = leadOf(textOf(runs));
      if (headingIsFinding(heading.level, lead)) add({ place: 'heading', id: lead.id, tag: lead.tag, sentence: clean(textOf(runs).slice(lead.end)), src: node.src });
      continue;
    }
    if (node.type === 'table') {
      ofTable(node as Table, add);
      continue;
    }
    if (node.type === 'list') ofList(node as List, add);
    const children = node.children ?? [];
    for (let i = children.length - 1; i >= 0; i--) todo.push(children[i]!);
  }
  return out.sort((a, b) => a.src.start - b.src.start);
}
