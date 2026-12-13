// The text side of reading RTF: bytes become characters in the code page of their font, characters become runs with the
// look of the group they were in, and a paragraph, cell or row that ends becomes a record of the bytes it came from.
import { decodeLegacy, labelOfCodePage } from '../encoding/decode.ts';
import { run, type OfficeImage, type Run } from './model.ts';
import type { State } from './rtf-state.ts';
import { isLead, stripControls, decodeStoreRun } from './rtf-text.ts';
import type { Rec } from './rtf-tables.ts';

function pageOfFont(st: State): number {
  const f = st.fonts.get(st.top.c.font);
  return f?.page ?? st.docPage;
}

export function take(st: State, at: number): void {
  if (st.paraStart < 0) st.paraStart = at;
}

/** `shown`: whether it is text a field's result showed (an address the reader writes after a link is not). */
export function appendRun(st: State, text: string, at: number, shown = true): void {
  const c = st.top.c;
  if (c.hidden || text === '') return;
  if (!st.chars.take(text.length)) return;
  take(st, at);
  if (shown) for (let f = st.top.field; f; f = f.outer) if (f.shown.length < 4096) f.shown += text;
  const visible = text.replace(/\s+/g, '').length;
  if (visible > 0) {
    st.minSize = Math.min(st.minSize, c.size);
    st.paraChars += visible;
    st.sizeChars.set(c.size, (st.sizeChars.get(c.size) ?? 0) + visible);
  }
  const code = st.fonts.get(c.font)?.code ?? false;
  const look: Omit<Run, 't' | 'text'> = { ...(c.b && { b: true }), ...(c.i && { i: true }), ...(c.s && { s: true }), ...(c.sub && { sub: true }), ...(c.sup && { sup: true }), ...(code && { code: true }) };
  const last = st.kids[st.kids.length - 1];
  if (last?.t === 'run' && !!last.b === !!look.b && !!last.i === !!look.i && !!last.s === !!look.s && !!last.sub === !!look.sub && !!last.sup === !!look.sup && !!last.code === !!look.code) {
    st.kids[st.kids.length - 1] = { ...last, text: last.text + text };
  } else st.kids.push(run(text, look));
}

/** Text into whatever the current group collects. */
export function emit(st: State, text: string, at: number): void {
  switch (st.top.dest) {
    case 'body':
      appendRun(st, text, at);
      return;
    case 'fonttbl':
      if (st.curFont && !st.curFont.done) {
        const semi = text.indexOf(';');
        st.curFont.name += semi < 0 ? text : text.slice(0, semi);
        if (semi >= 0) commitFont(st);
      }
      return;
    case 'stylesheet':
      if (st.curStyle && !st.curStyle.done) {
        const semi = text.indexOf(';');
        st.curStyle.name += semi < 0 ? text : text.slice(0, semi);
        if (semi >= 0) commitStyle(st);
      }
      return;
    case 'infofield':
      if (st.info[st.top.name] === undefined || st.info[st.top.name]!.length < 4096) st.info[st.top.name] = (st.info[st.top.name] ?? '') + text;
      return;
    case 'generator':
      if (st.generator.length < 512) st.generator += text;
      return;
    case 'objclass':
      if (st.objClass.length < 256) st.objClass += text;
      return;
    case 'fldinst':
      if (st.top.field && st.top.field.inst.length < 4096) st.top.field.inst += text;
      return;
    case 'listtext':
      if ((st.listMark ?? '').length < 64) st.listMark = (st.listMark ?? '') + text;
      return;
    default:
      return;
  }
}

export function flush(st: State): void {
  if (st.pending.length === 0) return;
  const b = Uint8Array.from(st.pending);
  st.pending = [];
  st.needTrail = false;
  let text: string | null = null;
  // UTF-8 only when the file says so, or says nothing and a run written raw reads as nothing else.
  const undeclared = !st.pageDeclared && (st.fonts.get(st.top.c.font)?.page ?? null) === null;
  if (st.options.storeText === true && st.pendingPage !== 65001 && b.some((x) => x >= 0x80)) {
    emit(st, stripControls(decodeStoreRun(b, st.pendingRawOnly, labelOfCodePage(st.pendingPage))), st.flushAt);
    return;
  }
  if (st.pendingPage === 65001 || (st.pendingRawOnly && undeclared && b.some((x) => x >= 0x80))) {
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(b);
    } catch {
      text = null;
    }
  }
  if (text === null) {
    const label = labelOfCodePage(st.pendingPage);
    text = label ? decodeLegacy(b, label) : Array.from(b, (x) => (x < 0x80 ? String.fromCharCode(x) : '�')).join('');
  }
  emit(st, stripControls(text), st.flushAt);
}

/** A byte of text, raw or written by number: either way in the code page of its font, or else of the document. */
export function addByte(st: State, b: number, byNumber: boolean, at: number): void {
  const page = pageOfFont(st);
  // A double-byte character's trail stays with its lead, however it is written.
  if (st.pending.length > 0 && st.pendingPage !== page && !st.needTrail) flush(st);
  if (st.pending.length === 0) {
    st.pendingPage = page;
    st.pendingRawOnly = true;
    st.flushAt = at;
  }
  if (byNumber && b >= 0x80) st.pendingRawOnly = false;
  st.pending.push(b);
  if (st.needTrail) st.needTrail = false;
  else if (isLead(st.pendingPage, b)) st.needTrail = true;
}

export function commitFont(st: State): void {
  if (!st.curFont || st.curFont.done) return;
  st.curFont.done = true;
  const name = st.curFont.name.trim();
  st.fonts.set(st.curFont.id, { page: st.curFont.page, code: st.curFont.code || /courier|consolas|mono|menlo|lucida console|fixedsys/i.test(name), name });
}
export function commitStyle(st: State): void {
  if (!st.curStyle || st.curStyle.done) return;
  st.curStyle.done = true;
  if (st.curStyle.id !== null) st.styles.set(st.curStyle.id, { name: st.curStyle.name.trim(), outline: st.curStyle.outline });
}

export function finishPara(st: State, end: Rec['end'], e: number): void {
  flush(st);
  const p = st.top.p;
  const mark = st.listMark?.replace(/[\t ]+$/, '').trim() ?? null;
  let list: Rec['list'] = null;
  if (p.ls > 0 || p.pn || (mark !== null && mark !== '')) {
    const num = mark ? /^\(?(\d{1,9})[.)]/.exec(mark) : null;
    const ordered = p.pn?.ordered ?? (mark !== null && /^\(?(\d{1,9}|[a-zA-Z]{1,4})[.)]/.test(mark));
    list = { ordered, start: num ? Number(num[1]) : (p.pn?.start ?? 1), level: Math.min(8, p.ilvl) };
  }
  if (st.kids.length > 0 || end !== 'par') {
    st.recs.push({ end, kids: st.kids, s: st.paraStart < 0 ? st.tokStart : st.paraStart, e, intbl: p.intbl || end !== 'par', list, outline: p.outline, style: p.style, minSize: st.minSize, chars: st.paraChars });
  }
  st.kids = [];
  st.paraStart = -1;
  st.minSize = Number.POSITIVE_INFINITY;
  st.paraChars = 0;
  st.listMark = null;
}

export function addImage(st: State, img: OfficeImage, at: number): void {
  if (!st.objects.take()) return;
  take(st, at);
  st.images.push(img);
  st.kids.push({ t: 'image', image: st.images.length - 1 });
}