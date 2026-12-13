// The control words of an RTF file, after the destinations: the document's own (code page, default font, `\u`), those a
// destination reads for itself (fonts, styles, dates, pictures, list numbering), the character and paragraph properties,
// and the words that end a paragraph, a cell or a row.
import { commitFont, emit, finishPara, flush, take } from './rtf-emit.ts';
import { destination } from './rtf-dest.ts';
import type { State } from './rtf-state.ts';
import { CHARSET_PAGES, PICTURE_FORMATS, plainChars, plainPara, SKIPPED, SYMBOLS } from './rtf-tables.ts';
import { stripControls } from './rtf-text.ts';

const toggle = (param: number | null): boolean => param === null || param !== 0;

/** The words about the document: its code page, default font and `\\u` characters. */
function docWord(st: State, word: string, param: number | null, at: number): boolean {
  const c = st.top.c;
  switch (word) {
    // The document.
    case 'ansicpg':
      if (param !== null && param > 0) {
        st.docPage = param;
        st.pageDeclared = true;
      }
      return true;
    case 'ansi':
      return true;
    case 'mac':
      st.docPage = 10000;
      st.pageDeclared = true;
      return true;
    case 'pc':
      st.docPage = 437;
      st.pageDeclared = true;
      return true;
    case 'pca':
      st.docPage = 850;
      st.pageDeclared = true;
      return true;
    case 'deff':
      if (param !== null) st.deff = param;
      st.top.c = { ...c, font: st.deff };
      return true;
    case 'uc':
      st.top.uc = Math.max(0, Math.min(16, param ?? 1));
      return true;
    case 'u': {
      if (param === null) return true;
      const code = param < 0 ? param + 65536 : param;
      if (st.top.dest === 'body' || st.top.dest === 'listtext' || st.top.dest === 'fldinst' || st.top.dest === 'infofield' || st.top.dest === 'objclass' || st.top.dest === 'generator') {
        flush(st);
        emit(st, stripControls(String.fromCharCode(code & 0xffff)), at);
      }
      st.skipLeft = st.top.uc;
      return true;
    }
  }
  return false;
}

/** The words the group's own destination reads: fonts, styles, dates, page count, picture format, list numbering. */
function destWord(st: State, word: string, param: number | null): boolean {
  switch (st.top.dest) {
    case 'fonttbl':
      if (word === 'f' && param !== null) {
        commitFont(st);
        st.curFont = { id: param, page: null, code: false, name: '', done: false };
      } else if (st.curFont && !st.curFont.done) {
        if (word === 'fcharset' && param !== null) st.curFont.page = param === 0 || param === 1 || param === 2 ? null : (CHARSET_PAGES[param] ?? null);
        else if (word === 'cpg' && param !== null) st.curFont.page = param;
        else if (word === 'fmodern') st.curFont.code = true;
      }
      return true;
    case 'stylesheet':
      if (st.curStyle && !st.curStyle.done) {
        if (word === 's' && param !== null) st.curStyle.id = param;
        else if (word === 'cs' || word === 'ds' || word === 'ts' || word === 'tsrowd') st.curStyle.id = null;
        else if (word === 'outlinelevel' && param !== null) st.curStyle.outline = param;
      }
      return true;
    case 'time':
      if (param !== null && (word === 'yr' || word === 'mo' || word === 'dy' || word === 'hr' || word === 'min')) st.timeParts[word] = param;
      return true;
    case 'info':
      if (word === 'nofpages' && param !== null) st.pages = param;
      return true;
    case 'pict':
      if (st.currentPict && Object.hasOwn(PICTURE_FORMATS, word)) st.currentPict.format = PICTURE_FORMATS[word]!;
      return true;
    case 'pn':
      if (word === 'pnlvlblt') st.pnState.ordered = false;
      else if (word === 'pnlvlbody' || word === 'pndec' || word === 'pnucltr' || word === 'pnlcltr' || word === 'pnucrm' || word === 'pnlcrm') st.pnState.ordered ??= true;
      else if (word === 'pnstart' && param !== null) st.pnState.start = param;
      else if (word === 'pnlvlcont') st.pnState.ordered = null;
      return true;
    default:
      break;
  }
  return false;
}

/** Character properties, in every group that holds text. */
function charWord(st: State, word: string, param: number | null): boolean {
  const c = st.top.c;
  switch (word) {
    case 'plain':
      st.top.c = plainChars(st.deff);
      return true;
    case 'b':
      st.top.c = { ...c, b: toggle(param) };
      return true;
    case 'i':
      st.top.c = { ...c, i: toggle(param) };
      return true;
    case 'strike':
    case 'striked':
      st.top.c = { ...c, s: toggle(param) };
      return true;
    case 'sub':
      st.top.c = { ...c, sub: toggle(param), sup: false };
      return true;
    case 'super':
      st.top.c = { ...c, sup: toggle(param), sub: false };
      return true;
    case 'nosupersub':
      st.top.c = { ...c, sub: false, sup: false };
      return true;
    case 'v':
    case 'deleted':
      st.top.c = { ...c, hidden: toggle(param) };
      return true;
    case 'f':
      if (param !== null) st.top.c = { ...c, font: param };
      return true;
    case 'fs':
      if (param !== null && param > 0) st.top.c = { ...c, size: param };
      return true;
  }
  return false;
}

/** Paragraph properties. */
function paraWord(st: State, word: string, param: number | null): boolean {
  switch (word) {
    case 'pard':
      st.top.p = plainPara();
      return true;
    case 'intbl':
      st.top.p = { ...st.top.p, intbl: true };
      return true;
    case 'itap':
      st.top.p = { ...st.top.p, intbl: (param ?? 1) > 0 };
      return true;
    case 's':
      if (param !== null) st.top.p = { ...st.top.p, style: param };
      return true;
    case 'outlinelevel':
      if (param !== null) st.top.p = { ...st.top.p, outline: param };
      return true;
    case 'ls':
      if (param !== null) st.top.p = { ...st.top.p, ls: param };
      return true;
    case 'ilvl':
      if (param !== null) st.top.p = { ...st.top.p, ilvl: Math.max(0, param) };
      return true;
  }
  return false;
}

/** Text and structure in the body: the words that end a paragraph, a cell or a row, break a line or write a symbol. */
function bodyWord(st: State, word: string, at: number, end: number): void {
  switch (word) {
    case 'par':
    case 'sect':
    case 'page':
      finishPara(st, 'par', end);
      return;
    case 'cell':
      finishPara(st, 'cell', end);
      return;
    case 'row':
      finishPara(st, 'row', end);
      return;
    case 'nestcell':
    case 'nestrow':
    case 'line':
      take(st, at);
      st.kids.push({ t: 'br' });
      return;
    default: {
      if (Object.hasOwn(SYMBOLS, word)) emit(st, SYMBOLS[word]!, at);
    }
  }
}

/** Reads one control word and its number: what it opens, sets or writes. `at` is its backslash, `end` where its name and number stop. */
export function controlWord(st: State, word: string, param: number | null, at: number, end: number): void {
  const fresh = st.groupFresh;
  st.groupFresh = false;
  flush(st);
  // Raw bytes follow, in a skipped group too: braces among them are data.
  if (word === 'bin') {
    const len = Math.max(0, Math.min(param ?? 0, st.n - end));
    if (st.currentPict && st.top.dest === 'pict') st.currentPict.bytes += len;
    st.binSkip = len;
    return;
  }
  if (st.skipLeft > 0) {
    st.skipLeft--;
    return;
  }
  const wasStar = st.star;
  st.star = false;
  if (word === 'rtf') {
    destination(st, word, param, at);
    return;
  }
  if (st.top.dest === 'skip') return;
  if (fresh || wasStar) {
    if (destination(st, word, param, at)) return;
    if (wasStar) {
      st.top.dest = 'skip';
      return;
    }
  } else if (word === 'field' || word === 'fldinst' || word === 'fldrslt' || word === 'pict' || word === 'object' || word === 'listtext' || word === 'pntext' || Object.hasOwn(SKIPPED, word)) {
    if (destination(st, word, param, at)) return;
  }
  if (docWord(st, word, param, at)) return;
  if (destWord(st, word, param)) return;
  if (charWord(st, word, param)) return;
  if (paraWord(st, word, param)) return;
  if (st.top.dest !== 'body') {
    if (st.top.dest === 'listtext' && word === 'tab') emit(st, '\t', at);
    return;
  }
  bodyWord(st, word, at, end);
}
