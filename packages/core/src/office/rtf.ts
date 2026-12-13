// An RTF file read into the office model, by hand: one pass over its bytes, a stack of groups, the character and paragraph
// properties each group sets. What it keeps is the text and what marks its structure: paragraphs, headings (by outline
// level, a heading style, or a size larger than the body's), bold, italic, struck, sub- and superscript, lists from
// their list text, tables from their cells and rows, line breaks. A field shows the result it last showed and a
// HYPERLINK's address is written after it as text; pictures and embedded objects are named, their bytes never decoded,
// and nothing a field names is fetched or run. Characters written by number (`\'hh`) are read in the code page the file
// declares (`\ansicpg`, or a font's `\fcharset`), never guessed; `\u` takes its `\ucN` fallback with it. Every block
// records the bytes of the file it came from, so the page maps back to them. Groups past the depth cap and text past the
// output cap are not read, and the page says so. Pure.
//
// The reader is split by what each part knows: `rtf-scan.ts` finds the tokens, `rtf-words.ts` and `rtf-dest.ts` say what
// control words and destinations mean, `rtf-emit.ts` turns bytes into runs and paragraphs, `rtf-assemble.ts` turns the
// paragraphs into blocks, and `rtf-state.ts` is what they share while one file is read.
import { labelOfCodePage, nameOf } from '../encoding/decode.ts';
import { figure } from '../util/budget.ts';
import { emptyProps, type OfficeDoc, type OfficeProps } from './model.ts';
import { assemble } from './rtf-assemble.ts';
import { finishPara } from './rtf-emit.ts';
import { scan } from './rtf-scan.ts';
import { newState, type State } from './rtf-state.ts';
import { RTF_LIMITS } from './rtf-tables.ts';
import { OfficeError } from './xml.ts';

export { hyperlinkOf } from './rtf-field.ts';
export { RTF_LIMITS };

export const startsAsRtf = (bytes: Uint8Array): boolean => {
  let i = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf ? 3 : 0;
  while (i < bytes.length && (bytes[i] === 0x20 || bytes[i] === 0x0a || bytes[i] === 0x0d || bytes[i] === 0x09)) i++;
  return bytes[i] === 0x7b && bytes[i + 1] === 0x5c && bytes[i + 2] === 0x72 && bytes[i + 3] === 0x74 && bytes[i + 4] === 0x66;
};


export interface RtfOptions {
  /**
   * The bytes are a store's text, not the file's own: raw bytes above 7F that are well-formed UTF-8 are that text (a
   * file saved as UTF-8 whatever it declares, or a legacy one as Source edited it), and only other runs are the code page's.
   */
  readonly storeText?: boolean;
}

/** Reads `bytes` as RTF. Throws `OfficeError` with the sentence the page says when they are not RTF. */
export function readRtf(bytes: Uint8Array, options: RtfOptions = {}): OfficeDoc {
  if (!startsAsRtf(bytes)) throw new OfficeError('Its bytes do not start with {\\rtf, as every RTF file does.');
  const st = newState(bytes, options);
  const end = scan(st);
  if (st.kids.length > 0) finishPara(st, 'par', Math.min(end, st.n));
  const blocks = assemble(st.recs, st.styles, st.sizeChars);
  return {
    format: 'rtf',
    blocks: blocks.blocks,
    notes: [],
    images: st.images,
    props: propsOf(st),
    counts: { comments: 0, footnotes: 0, endnotes: 0, slides: 0, hiddenSlides: 0, speakerNotes: 0 },
    leftOut: st.leftOut,
    sources: blocks.sources,
    cut: capsMet(st),
    said: codePageSaid(st),
  };
}

/** The sentences for each cap the reading met. */
function capsMet(st: State): string[] {
  const cut: string[] = [];
  if (st.depth.hit) cut.push(`Groups nested more than ${st.depth.limit} deep are not read: ${figure(st.depth.refused)} of them, and all they hold, are left out.`);
  if (st.chars.hit) cut.push(`Only the first ${(st.chars.limit / 1024 / 1024).toFixed(0)} MB of text is read; the rest of the file is not shown.`);
  if (st.objects.hit) cut.push(`Only the first ${figure(st.objects.limit)} pictures and objects are named; ${figure(st.objects.refused)} more are left out.`);
  return cut;
}

/** What the reader says of the code page it read characters written by number in. */
function codePageSaid(st: State): string[] {
  const label = labelOfCodePage(st.docPage);
  return [
    label
      ? `Characters written by number are read in code page ${st.docPage} (${nameOf(label).replace(/^windows-/, 'Windows-')}), as the file says${st.fonts.size && [...st.fonts.values()].some((f) => f.page !== null) ? ', or in the code page its font declares' : ''}.`
      : `The file’s code page, ${st.docPage}, is not one Marxy reads: characters written by number in it show as �.`,
  ];
}

/** The file's own facts: title, author, who saved it and when, its application and page count. */
function propsOf(st: State): OfficeProps {
  return {
    ...emptyProps(),
    title: st.info.title?.trim() || null,
    subject: st.info.subject?.trim() || null,
    creator: st.info.author?.trim() || null,
    lastModifiedBy: st.info.operator?.trim() || null,
    created: st.times.creatim ?? null,
    modified: st.times.revtim ?? null,
    application: st.generator.replace(/;\s*$/, '').trim() || null,
    pages: st.pages,
  };
}
