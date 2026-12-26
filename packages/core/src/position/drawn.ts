// Where a byte of a block is in the text its page draws. A share of the block's source is no guide: a link's address, a
// tag or a comment is written and not drawn, and one long address moves the place by lines.
import type { Node } from '../contracts/ast.ts';
import { utf8Length } from '../util/count.ts';

export interface DrawnPlace {
  /** How much of the block's drawn text comes before the byte, 0 to 1. */
  readonly share: number;
  /** The word at the byte, from the byte on, as it is drawn: '' where the byte is in markup. */
  readonly word: string;
}

/** What raw HTML does not draw: comments, scripts and styles whole, and tags (a bare `<` is text). One cut short runs to the end. */
const UNDRAWN = /<!--[\s\S]*?(?:-->|$)|<(script|style)\b[\s\S]*?(?:<\/\1\s*>|$)|<[a-z/!?][^>]*(?:>|$)/gi;

const drawnHtml = (html: string): string => html.replace(UNDRAWN, '');

/** The UTF-16 offset in `value` that `bytes` of UTF-8 come to; near enough where the source has escapes or entities. */
function unitsAt(value: string, bytes: number): number {
  let at = 0;
  let seen = 0;
  while (at < value.length && seen < bytes) {
    const code = value.codePointAt(at)!;
    seen += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
    at += code > 0xffff ? 2 : 1;
  }
  return at;
}

const LF = 10;
const CR = 13;

/**
 * The UTF-16 offset in `value` of `byte`, for a value of whole lines written from byte `start` on. In a quote or a list each
 * line is written after a `> ` or an indent that the value does not hold, so the line is counted, and the place in it is
 * told from the line's end.
 */
function unitsInLines(value: string, bytes: Uint8Array, start: number, byte: number): number {
  let line = 0;
  for (let i = start; i < byte; i++) {
    if (bytes[i] !== LF) continue;
    const end = value.indexOf('\n', line);
    if (end < 0) return value.length;
    line = end + 1;
  }
  let rest = 0;
  for (let i = byte; i < bytes.length && bytes[i] !== LF && bytes[i] !== CR; i++) {
    const b = bytes[i]!;
    if ((b & 0xc0) !== 0x80) rest += b < 0xf0 ? 1 : 2;
  }
  let end = value.indexOf('\n', line);
  if (end < 0) end = value.length;
  if (end > line && value.charCodeAt(end - 1) === CR) end--;
  return Math.max(line, end - rest);
}

const wordFrom = (text: string): string => /^[^\s<]{0,40}/.exec(text)![0];

/** Where `byte` is in what `block` draws; `bytes`: the file they are in. */
export function drawnPlace(block: Node, byte: number, bytes: Uint8Array): DrawnPlace {
  let before = 0;
  let total = 0;
  let word = '';
  /** `value` is written from byte `start` on; `lines`: as whole lines of the file. */
  const leaf = (value: string, start: number, end: number, lines = false): void => {
    total += value.length;
    if (byte >= end) before += value.length;
    else if (byte >= start) {
      const at = lines ? unitsInLines(value, bytes, start, byte) : unitsAt(value, byte - start);
      before += at;
      word = wordFrom(value.slice(at));
    }
  };
  const visit = (node: Node): void => {
    switch (node.type) {
      case 'text':
        return leaf(node.value, node.src.start, node.src.end);
      case 'code':
      case 'mathInline': {
        // The marks round it are not drawn: as many on each side.
        const marks = Math.max(0, Math.floor((node.src.end - node.src.start - utf8Length(node.value)) / 2));
        return leaf(node.value, node.src.start + marks, node.src.end);
      }
      case 'softBreak':
      case 'hardBreak':
        return leaf('\n', node.src.start, node.src.end);
      case 'footnoteReference':
        return leaf(node.label, node.src.start, node.src.end);
      case 'codeBlock':
        return leaf(node.value, node.content.start, node.content.end, true);
      case 'frontmatter':
        return leaf(node.value, (node.content ?? node.src).start, node.src.end);
      case 'mathBlock':
        return leaf(node.value, node.src.start, node.src.end);
      case 'htmlBlock': {
        total += drawnHtml(node.value).length;
        if (byte < node.src.start) return;
        const at = unitsInLines(node.value, bytes, node.src.start, byte);
        before += drawnHtml(node.value.slice(0, at)).length;
        if (byte < node.src.end) word = wordFrom(node.value.slice(at));
        return;
      }
      default:
        for (const child of node.children ?? []) visit(child);
    }
  };
  visit(block);
  return { share: total > 0 ? before / total : 0, word };
}
