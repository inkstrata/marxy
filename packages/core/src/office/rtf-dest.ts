// The groups an RTF file opens that name where their content goes: a destination word starts one, and decides whether the
// group is the font table, the style sheet, a picture, a field, a list's text, or skipped whole.
import { addImage, appendRun } from './rtf-emit.ts';
import { hyperlinkOf } from './rtf-field.ts';
import { INFO_FIELDS, SKIPPED, type Field } from './rtf-tables.ts';
import type { State } from './rtf-state.ts';
import { sizeWords } from './rtf-text.ts';

export function destination(st: State, word: string, param: number | null, at: number): boolean {
  const outer = st.top.dest;
  switch (word) {
    case 'rtf':
      if (!st.started) {
        st.started = true;
        st.top.dest = 'body';
      }
      return true;
    case 'fonttbl':
      st.top.dest = 'fonttbl';
      return true;
    case 'stylesheet':
      st.top.dest = 'stylesheet';
      st.top.name = 'sheet';
      return true;
    case 'shppict':
      // Holds the picture itself; its `nonshppict` twin, for older readers, is skipped.
      return true;
    case 'info':
      st.top.dest = 'info';
      return true;
    case 'creatim':
    case 'revtim':
      if (outer !== 'info') return false;
      st.top.dest = 'time';
      st.top.name = word;
      st.timeParts = {};
      st.top.close = () => {
        const t = st.timeParts;
        if (t.yr) {
          const two = (x: number | undefined): string => String(x ?? 0).padStart(2, '0');
          st.times[word] = `${t.yr}-${two(t.mo || 1)}-${two(t.dy || 1)}T${two(t.hr)}:${two(t.min)}:00`;
        }
      };
      return true;
    case 'generator':
      st.top.dest = 'generator';
      return true;
    case 'pict': {
      if (outer !== 'body') {
        st.top.dest = 'skip';
        return true;
      }
      st.top.dest = 'pict';
      const pict = { format: '', bytes: 0, start: st.groupStart };
      st.currentPict = pict;
      st.top.close = () => {
        addImage(st, { entry: null, alt: [pict.format || 'a picture', sizeWords(Math.ceil(pict.bytes))].join(', '), what: 'held picture' }, pict.start);
        st.currentPict = null;
      };
      return true;
    }
    case 'object': {
      if (outer !== 'body') {
        st.top.dest = 'skip';
        return true;
      }
      st.top.dest = 'object';
      st.objClass = '';
      const start = st.groupStart;
      st.top.close = () => addImage(st, { entry: null, alt: st.objClass.trim(), what: 'object' }, start);
      return true;
    }
    case 'objclass':
      st.top.dest = outer === 'object' ? 'objclass' : 'skip';
      return true;
    case 'field':
      if (outer !== 'body') return true;
      {
        const field: Field = { inst: '', shown: '', outer: st.top.field };
        st.top.field = field;
        const start = st.groupStart;
        st.top.close = () => {
          // Shown as text after the words it was on: an address the page never follows or fetches.
          const href = hyperlinkOf(field.inst);
          if (href !== null && href !== field.shown.trim()) appendRun(st, ` (${href})`, start, false);
        };
      }
      return true;
    case 'fldinst':
      st.top.dest = st.top.field ? 'fldinst' : 'skip';
      return true;
    case 'fldrslt':
      return true;
    case 'listtext':
    case 'pntext':
      st.top.dest = outer === 'body' ? 'listtext' : 'skip';
      if (outer === 'body') st.listMark = '';
      return true;
    case 'pn':
      if (outer !== 'body') {
        st.top.dest = 'skip';
        return true;
      }
      st.top.dest = 'pn';
      st.pnState = { ordered: null, start: 1 };
      {
        const state = st.pnState;
        st.top.close = (o) => {
          if (state.ordered !== null) o.p = { ...o.p, pn: { ordered: state.ordered, start: state.start } };
        };
      }
      return true;
    default:
      break;
  }
  if (INFO_FIELDS.has(word) && outer === 'info') {
    st.top.dest = 'infofield';
    st.top.name = word;
    return true;
  }
  if (Object.hasOwn(SKIPPED, word)) {
    const said = SKIPPED[word];
    if (said && outer !== 'skip') st.leftOut.add(said);
    st.top.dest = 'skip';
    return true;
  }
  void param;
  void at;
  return false;
}