// The shape of a report: a page dense with code spans, paths, tables, lists, headings and fenced blocks. It is told by
// counting marks in the lines detection already holds, and reads no word: nothing here knows a language, a name or who
// wrote the page. The bounds are counts and shares of characters, not of words, so a script written without spaces
// (Japanese, Chinese) is judged as any other.
//
// Two pages carry the marks and are not reports:
//  - contents: most of its lines are list items or table rows that open with a link. It is a way to other pages.
//  - an essay that shows code: nearly all of it is paragraphs, and it seldom names a file. A post or a chapter about
//    programming has code spans, headings and a block of code too; what it has and a report has not is running prose.
import { atxHeading } from '../util/text.ts';
import { fileTypeFor } from './registry.ts';

export const REPORT_SHAPE = {
  /** How many of the six signs a report shows. */
  signs: 3,
  /** Code spans: at least this many, and no thinner than one in so many characters. */
  spans: 4,
  charsPerSpan: 1500,
  paths: 2,
  items: 5,
  headings: 3,
  headingLevel: 4,
  /** Above this share of the characters in paragraphs, a page is running prose... */
  proseShare: 0.7,
  /** ...and a report only if it names a path at least once in so many characters. */
  charsPerPath: 1200,
  /** Above this share of the lines opening with a link, a page is contents. */
  linkShare: 0.5,
} as const;

const SPAN = /`[^`\n]+`/g;
const ITEM = /^[ \t]*(?:[-*+]|\d{1,9}[.)])[ \t]/;
/** A table's rule: dashes between bars, and nothing else on the line. */
const TABLE_RULE = /^ {0,3}(?=[^|\n]*\|)\|?[ \t]*:?-{3,}:?[ \t]*(?:\|[ \t]*:?-+:?[ \t]*)*\|?[ \t]*$/;
/** A list item or a table row whose first words are a link. */
const OPENS_WITH_LINK = /^[ \t]*(?:[-*+]|\d{1,9}[.)]|\|)[ \t]*(?:\*\*|`)?\[[^\]\n]+\]\(/;
/** What a paragraph does not open with: a heading, a list, a quote, a table, HTML, a picture, or an indented block. */
const NOT_PROSE = /^(?: {4}|\t| {0,3}(?:#|[-*+][ \t]|\d{1,9}[.)][ \t]|>|\||<|!\[|\[[^\]\n]*\]:))/;
/** What ends a paragraph with no blank line before it: a list, a quote or a table. A numbered list only from 1. */
const INTERRUPTS = /^ {0,3}(?:[-*+][ \t]|1[.)][ \t]|>|\|)/;
const PATH_CHAR = /[\w./-]/;

/**
 * Whether a code span reads as a path or a file's name: `src/a.ts`, `a.ts:12-20`, `docs/`. No space, a letter, and in
 * its last run a slash, or a dot before an extension the registry knows: `this.props` and `React.memo` are code.
 */
function namesPath(span: string): boolean {
  const text = span.slice(1, -1).replace(/:\d{1,9}(?:-\d{1,9})?$/, '');
  if (/\s/.test(text)) return false;
  let i = text.length;
  while (i > 0 && PATH_CHAR.test(text[i - 1]!)) i--;
  const run = text.slice(i);
  return /[A-Za-z]/.test(run) && (run.includes('/') || (run.includes('.') && fileTypeFor(run).id !== 'unknown'));
}

export interface ReportShape {
  /** The signs that showed, in the words a reader is given for them. */
  readonly signs: readonly string[];
  /** The line the first sign was seen on. */
  readonly line: number;
}

/**
 * The report's shape in `lines` (a page's lines outside its fenced blocks and HTML comments, blank ones included, each with its number),
 * or null. `fences` counts the fenced blocks those lines leave out.
 */
export function reportShape(lines: readonly { readonly n: number; readonly text: string }[], fences: number): ReportShape | null {
  let spans = 0;
  let paths = 0;
  let items = 0;
  let headings = 0;
  let tables = 0;
  let links = 0;
  let held = 0; // lines that hold something: not blank, a heading or a table's rule
  let chars = 0;
  let prose = 0;
  let first = 0;
  let paragraph = false; // whether the block this line belongs to opened as a paragraph
  let blank = true;
  for (const { n, text } of lines) {
    if (text.trim() === '') { blank = true; continue; }
    chars += text.length;
    const heading = atxHeading(text, 6);
    if (blank) paragraph = !NOT_PROSE.test(text);
    else if (INTERRUPTS.test(text)) paragraph = false;
    blank = heading !== null; // a heading is a block of its own, with or without a blank line after it
    if (paragraph && heading === null) prose += text.length;
    let sign = true;
    if (heading !== null) {
      if (heading.level <= REPORT_SHAPE.headingLevel) headings++;
    } else if (TABLE_RULE.test(text)) tables++;
    else {
      held++;
      sign = ITEM.test(text);
      if (sign) items++;
      if (OPENS_WITH_LINK.test(text)) links++;
    }
    if (text.includes('`')) {
      for (const [span] of text.matchAll(SPAN)) {
        spans++;
        sign = true;
        if (namesPath(span)) paths++;
      }
    }
    if (sign && first === 0) first = n;
  }
  const signs: string[] = [];
  if (spans >= REPORT_SHAPE.spans && spans * REPORT_SHAPE.charsPerSpan > chars) signs.push('code spans');
  if (paths >= REPORT_SHAPE.paths) signs.push('paths');
  if (tables > 0) signs.push('a table');
  if (items >= REPORT_SHAPE.items) signs.push('lists');
  if (headings >= REPORT_SHAPE.headings) signs.push('headings');
  if (fences > 0) signs.push('a code block');
  if (signs.length < REPORT_SHAPE.signs) return null;
  if (links > REPORT_SHAPE.linkShare * held) return null;
  if (prose > REPORT_SHAPE.proseShare * chars && paths * REPORT_SHAPE.charsPerPath < chars) return null;
  return { signs, line: first || 1 };
}
