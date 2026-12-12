// Everything the RTF reader holds while it reads one file, in one place: the bytes and where the scan is, the stack of
// groups, the fonts and styles declared so far, the paragraph being read and the paragraphs read. The scanner, the
// destination and control-word handlers and the text pipeline each take it and change the parts that are theirs.
import { budget, type Budget } from '../util/budget.ts';
import type { Inline, OfficeImage } from './model.ts';
import { plainChars, plainPara, RTF_LIMITS, type Frame, type Rec } from './rtf-tables.ts';
import type { RtfOptions } from './rtf.ts';

export interface FontDecl {
  page: number | null;
  code: boolean;
  name: string;
}

export interface State {
  readonly bytes: Uint8Array;
  readonly n: number;
  readonly options: RtfOptions;
  docPage: number;
  /** Whether the file names its code page (`\ansicpg`, `\mac`, `\pc`, `\pca`); `\ansi` alone is 1252 by default. */
  pageDeclared: boolean;
  deff: number;
  readonly fonts: Map<number, FontDecl>;
  readonly styles: Map<number, { name: string; outline: number | null }>;
  curFont: { id: number; page: number | null; code: boolean; name: string; done: boolean } | null;
  curStyle: { id: number | null; name: string; outline: number | null; done: boolean } | null;
  readonly info: Record<string, string>;
  readonly times: Record<string, string>;
  timeParts: Record<string, number>;
  generator: string;
  pages: number | null;
  readonly images: OfficeImage[];
  readonly objects: Budget;
  readonly leftOut: Set<string>;
  readonly depth: Budget;
  readonly chars: Budget;

  readonly stack: Frame[];
  top: Frame;
  started: boolean;
  /** Set by the scanner when what follows the document's own group is not read. */
  stopped: boolean;

  // The paragraph being read.
  kids: Inline[];
  paraStart: number;
  minSize: number;
  paraChars: number;
  listMark: string | null;
  readonly sizeChars: Map<number, number>;
  readonly recs: Rec[];

  // Bytes waiting to be decoded together: a double-byte character is two of them.
  pending: number[];
  pendingPage: number;
  needTrail: boolean;
  /** Where the waiting bytes began. */
  flushAt: number;
  /** Whether every byte above 7F waiting was written raw rather than by number. */
  pendingRawOnly: boolean;
  tokStart: number;
  skipLeft: number;
  star: boolean;
  binSkip: number;

  /** The class name an object group is collecting. */
  objClass: string;
  // Set and cleared by the picture group's own handlers.
  currentPict: { format: string; bytes: number; start: number } | null;
  pnState: { ordered: boolean | null; start: number };
  groupStart: number;
  groupFresh: boolean;
}

export function newState(bytes: Uint8Array, options: RtfOptions): State {
  return {
    bytes,
    n: bytes.length,
    options,
    docPage: 1252,
    pageDeclared: false,
    deff: 0,
    fonts: new Map(),
    styles: new Map(),
    curFont: null,
    curStyle: null,
    info: {},
    times: {},
    timeParts: {},
    generator: '',
    pages: null,
    images: [],
    objects: budget(RTF_LIMITS.objects),
    leftOut: new Set(),
    depth: budget(RTF_LIMITS.depth),
    chars: budget(RTF_LIMITS.chars),
    stack: [],
    top: { dest: 'skip', c: plainChars(0), p: plainPara(), uc: 1, field: null, close: null, name: '' },
    started: false,
    stopped: false,
    kids: [],
    paraStart: -1,
    minSize: Number.POSITIVE_INFINITY,
    paraChars: 0,
    listMark: null,
    sizeChars: new Map(),
    recs: [],
    pending: [],
    pendingPage: 0,
    needTrail: false,
    flushAt: 0,
    pendingRawOnly: true,
    tokStart: 0,
    skipLeft: 0,
    star: false,
    binSkip: 0,
    objClass: '',
    currentPict: null,
    pnState: { ordered: null, start: 1 },
    groupStart: 0,
    groupFresh: false,
  };
}
