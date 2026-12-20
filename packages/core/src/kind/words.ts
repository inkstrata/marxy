// What the app calls a file, said once. Every list that names a kind (the file card, the Reading card, the places
// list, an archive's entries, the Read as menu) reads from the three tables below, so a kind has one name everywhere.
//
// An entry has a noun ("workbook": lower case, no article), a title form ("Workbook": how a menu or a heading
// names it) and a verdict form (the line that says what a file is, "Workbook": the report of what the file is, ready
// for a card to lead with). A mass or proper noun that takes no article ("audio", "CSV", "MIDI notes") is `bare`.
//
// Three tables, because three kinds of id name a reading:
//  - `ROW_KIND_WORDS`: the file-type registry's row ids (`png` is `image`, `xlsx` is `spreadsheet`), for rows the registry
//    does not name by language: every binary row with a page or a card, and the text rows the language does not name well;
//  - `VIEWER_KIND_WORDS`: the pane viewers' kinds (`sheet`, `pdf`, `media`);
//  - `READER_KIND_WORDS`: the contract's reader kinds (`article`, `changelog`).
// `words.test.ts` fails on a row, viewer or reader kind with no entry. To name a new kind, add its entry here and
// nowhere else. Core takes no DOM, so a viewer kind list that the desktop types is repeated in `VIEWER_KINDS`.
import type { Kind } from '../contracts/kinds.ts';

export interface KindWords {
  /** "workbook", "PDF", "MIDI notes": lower case unless it is a name, no article. */
  readonly noun: string;
  /** "Workbook": the noun as a title, no article. */
  readonly title: string;
  /** "Workbook", "PDF document": what a card leads with when it says what a file is. The file card leads with it. */
  readonly verdict: string;
  /** The noun takes no article: "audio", "CSV", "MIDI notes". */
  readonly bare: boolean;
}

const up = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

function entry(noun: string, verdict?: string, bare = false): KindWords {
  return { noun, title: up(noun), verdict: verdict ?? up(noun), bare };
}

/** "a workbook", "an image", "a PDF", "an SVG drawing"; a bare noun as it is. */
export function aNoun(w: KindWords): string {
  if (w.bare) return w.noun;
  const acronym = /^[A-Z]{2,}/.test(w.noun);
  const an = acronym ? 'AEFHILMNORSX'.includes(w.noun.charAt(0)) : /^[aeiou]/i.test(w.noun);
  return `${an ? 'an' : 'a'} ${w.noun}`;
}

/** "A workbook", "An image", "Documentation": the noun with its article, as a menu names a reading. */
export const aTitle = (w: KindWords): string => up(aNoun(w));

/** File-type rows by id. */
export const ROW_KIND_WORDS: Readonly<Record<string, KindWords>> = {
  image: entry('image'),
  audio: entry('audio', 'Audio', true),
  video: entry('video', 'Video', true),
  archive: entry('archive'),
  'archive-other': entry('archive'),
  font: entry('font'),
  'font-other': entry('font'),
  midi: entry('MIDI notes', 'MIDI file', true),
  pdf: entry('PDF', 'PDF document'),
  shortcut: entry('Windows shortcut'),
  program: entry('Windows program or library'),
  executable: entry('program or a library'),
  office: entry('office document'),
  'office-document': entry('office document'),
  'outlook-message': entry('Outlook message'),
  database: entry('database'),
  spreadsheet: entry('workbook'),
  book: entry('book'),
  csv: entry('CSV', 'CSV table', true),
  jsonl: entry('JSON Lines', 'JSON Lines records', true),
  ipynb: entry('notebook'),
  eml: entry('mail message'),
  svg: entry('SVG drawing'),
  certificate: entry('certificate'),
  rtf: entry('RTF', 'RTF document', true),
  log: entry('log'),
  diff: entry('patch'),
  terminal: entry('terminal session'),
  html: entry('web page'),
  'text-changelog': entry('changelog'),
  'text-notes': entry('notes', 'Notes', true),
  shellscript: entry('shell script'),
  dotenv: entry('settings', 'Settings', true),
  'theme-css': entry('theme file'),
  'theme-toml': entry('theme file'),
};

/** The pane viewers' kinds, in core's words (the desktop's `PaneViewer['kind']` is held equal by its type). */
export const VIEWER_KINDS = ['card', 'image', 'archive', 'pdf', 'sqlite', 'sheet', 'mail', 'page', 'font', 'media', 'office', 'book', 'app'] as const;
export type ViewerKind = (typeof VIEWER_KINDS)[number];

/** Pane viewers by kind. */
export const VIEWER_KIND_WORDS: Readonly<Record<ViewerKind, KindWords>> = {
  card: entry('No reading', 'No reading', true),
  image: entry('image'),
  archive: entry('archive'),
  pdf: entry('PDF', 'PDF document'),
  sqlite: entry('database'),
  sheet: entry('workbook'),
  mail: entry('message', 'Mail message'),
  page: entry('page'),
  font: entry('font'),
  media: entry('recording', 'Audio or video'),
  office: entry('document'),
  book: entry('book'),
  app: entry('page of Marxy'),
};

/** The contract's reader kinds. */
export const READER_KIND_WORDS: Readonly<Record<Kind, KindWords>> = {
  article: entry('article'),
  report: entry('report'),
  book: entry('book'),
  readme: entry('readme'),
  docs: entry('documentation', 'Documentation', true),
  code: entry('code', 'Code', true),
  transcript: entry('transcript'),
  data: entry('data', 'Data', true),
  notes: entry('notes', 'Notes', true),
  changelog: entry('changelog'),
  log: entry('log'),
  terminal: entry('terminal session'),
  diff: entry('patch'),
  html: entry('HTML', 'HTML page', true),
};

/** The one phrase for a file the app has no reading for. */
export const NO_READING = 'No reading';

/** The one sentence that explains it: "Marxy has no reading for a PNG image" */
export const noReadingFor = (what: string): string => `Marxy has no reading for ${what}`;

/** A file-type row's noun with its article ("a workbook"), or undefined for a row the table does not name. */
export const rowNoun = (id: string): string | undefined => {
  const w = ROW_KIND_WORDS[id];
  return w ? aNoun(w) : undefined;
};

/** A file-type row's verdict form ("PDF document", "Workbook"), or undefined for a row the table does not name. */
export const rowVerdict = (id: string): string | undefined => ROW_KIND_WORDS[id]?.verdict;
