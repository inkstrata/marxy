// What the RTF reader knows by name and the shapes it keeps while reading: the limits, the code page a font's charset
// means, the symbol and destination words, and the character, paragraph, field and group records.
import { OFFICE_LIMITS } from './xml.ts';
import type { Inline } from './model.ts';

export const RTF_LIMITS = {
  /** Groups nested deeper than this are skipped whole. */
  depth: OFFICE_LIMITS.depth,
  /** Characters of text read; past it the rest of the file is not read. */
  chars: OFFICE_LIMITS.chars,
  /** Pictures and objects named. */
  objects: 10_000,
} as const;

// A font's declared character set, as the code page its `\'hh` bytes are in. 0 and 1 are the document's own.
export const CHARSET_PAGES: Readonly<Record<number, number>> = {
  77: 10000, 128: 932, 129: 949, 130: 1361, 134: 936, 136: 950, 161: 1253, 162: 1254, 163: 1258, 177: 1255, 178: 1256, 186: 1257, 204: 1251, 222: 874, 238: 1250, 255: 437,
};

export const SYMBOLS: Readonly<Record<string, string>> = {
  emdash: '—', endash: '–', emspace: ' ', enspace: ' ', qmspace: ' ', bullet: '•', lquote: '‘', rquote: '’', ldblquote: '“', rdblquote: '”',
  zwj: '‍', zwnj: '‌', zwbo: '​', ltrmark: '‎', rtlmark: '‏', tab: '\t',
};

// Destinations that hold nothing the page shows, as the account words for those worth naming.
export const SKIPPED: Readonly<Record<string, string | null>> = {
  colortbl: null, header: 'headers and footers', headerl: 'headers and footers', headerr: 'headers and footers', headerf: 'headers and footers',
  footer: 'headers and footers', footerl: 'headers and footers', footerr: 'headers and footers', footerf: 'headers and footers',
  footnote: 'footnotes', annotation: 'comments', atnid: null, atnauthor: null, atrfstart: null, atrfend: null,
  shp: 'shapes and floating pictures', shpgrp: 'shapes and floating pictures', do: 'shapes and floating pictures', nonshppict: null,
  xe: null, tc: null, tcn: null, txe: null, rxe: null, private: null, filetbl: null, revtbl: null, listtable: null, listoverridetable: null,
  rsidtbl: null, xmlnstbl: null, themedata: null, colorschememapping: null, datastore: null, latentstyles: null, pgdsctbl: null,
  mmathPr: null, pntxtb: null, pntxta: null, ftnsep: null, ftnsepc: null, ftncn: null, aftnsep: null, aftnsepc: null, aftncn: null,
  printim: null, buptim: null, keywords: null, userprops: null, docvar: null, bkmkstart: null, bkmkend: null, wgrffmtfilter: null,
  blipuid: null, picprop: null, nesttableprops: null, fldtype: null, objdata: null, result: null, panose: null, falt: null, fontemb: null,
};

export const INFO_FIELDS = new Set(['title', 'subject', 'author', 'operator', 'company', 'doccomm']);

export type Dest = 'body' | 'skip' | 'fonttbl' | 'stylesheet' | 'info' | 'infofield' | 'time' | 'generator' | 'pict' | 'object' | 'objclass' | 'fldinst' | 'listtext' | 'pn';

export interface Chars {
  b: boolean;
  i: boolean;
  s: boolean;
  sub: boolean;
  sup: boolean;
  hidden: boolean;
  font: number;
  /** Half-points, as `\fs` says. */
  size: number;
}

export interface Para {
  intbl: boolean;
  style: number;
  outline: number | null;
  ls: number;
  ilvl: number;
  pn: { readonly ordered: boolean; readonly start: number } | null;
}

export interface Field {
  inst: string;
  /** The text its result showed, a field nested in it included. */
  shown: string;
  readonly outer: Field | null;
}

export interface Frame {
  dest: Dest;
  c: Chars;
  p: Para;
  uc: number;
  field: Field | null;
  /** Run once the group closes, with the group it was inside. */
  close: ((outer: Frame) => void) | null;
  /** The info field or time a group fills. */
  name: string;
}

export interface Rec {
  readonly end: 'par' | 'cell' | 'row';
  readonly kids: Inline[];
  readonly s: number;
  readonly e: number;
  readonly intbl: boolean;
  readonly list: { readonly ordered: boolean; readonly start: number; readonly level: number } | null;
  readonly outline: number | null;
  readonly style: number;
  readonly minSize: number;
  readonly chars: number;
}

export const plainChars = (font: number): Chars => ({ b: false, i: false, s: false, sub: false, sup: false, hidden: false, font, size: 24 });
export const plainPara = (): Para => ({ intbl: false, style: 0, outline: null, ls: 0, ilvl: 0, pn: null });

export const isLetter = (c: number): boolean => (c >= 0x61 && c <= 0x7a) || (c >= 0x41 && c <= 0x5a);
export const isDigit = (c: number): boolean => c >= 0x30 && c <= 0x39;
export const hexOf = (c: number): number => (isDigit(c) ? c - 0x30 : c >= 0x61 && c <= 0x66 ? c - 0x57 : c >= 0x41 && c <= 0x46 ? c - 0x37 : -1);

export const PICTURE_FORMATS: Readonly<Record<string, string>> = {
  pngblip: 'PNG', jpegblip: 'JPEG', emfblip: 'EMF', wmetafile: 'WMF', pmmetafile: 'OS/2 metafile', macpict: 'PICT', dibitmap: 'bitmap', wbitmap: 'bitmap',
};

