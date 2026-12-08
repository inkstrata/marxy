// A Markdown parse restated for the LF copy of its bytes (no byte-order mark, every CRLF and CR an LF), which is the
// text a transform reads. The two parses differ only in where each offset falls and in the line endings strings hold,
// so a file with a mark or CR line ends is not parsed a second time. Pure.
import type { Document, Node, Source } from '../contracts/ast.ts';
import type { ParsedText } from '../transforms/types.ts';

const strict = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
const CR = 0x0d;
const LF = 0x0a;

/**
 * `ast`, the parse of `bytes`, as the parse of their LF copy, with that copy. Null when the bytes are not UTF-8 or open
 * with more than one byte-order mark (a transform takes only one off). Costs a pass over the bytes and one over the
 * tree, a fraction of a parse.
 */
export function lfParseOf(bytes: Uint8Array, ast: Document): ParsedText | null {
  let raw: string;
  try {
    raw = strict.decode(bytes);
  } catch {
    return null;
  }
  const bom = raw.charCodeAt(0) === 0xfeff;
  if (bom && raw.charCodeAt(1) === 0xfeff) return null;
  const body = bom ? raw.slice(1) : raw;
  // Where a CR that is dropped sits (the CR of a CRLF; a lone CR only turns into an LF), in byte order.
  const dropped: number[] = [];
  for (let at = bytes.indexOf(CR); at !== -1; at = bytes.indexOf(CR, at + 1)) if (bytes[at + 1] === LF) dropped.push(at);
  const mark = bom ? 3 : 0;
  const moved = (offset: number): number => {
    let low = 0;
    let high = dropped.length;
    while (low < high) {
      const mid = (low + high) >> 1;
      if (dropped[mid]! < offset) low = mid + 1;
      else high = mid;
    }
    return Math.max(0, offset - mark - low);
  };
  const hasCr = bytes.indexOf(CR) !== -1;
  const text = (s: string): string => (hasCr && s.includes('\r') ? s.replace(/\r\n|\r/g, '\n') : s);
  const source = (src: Source): Source => ({ file: src.file, start: moved(src.start), end: moved(src.end) });
  // A node's `src` and `content` are ranges and `children` are nodes; everything else is a plain value.
  const restate = (node: Node): Node => {
    const out: Record<string, unknown> = { ...node };
    for (const key in out) {
      const value = out[key];
      if (typeof value === 'string') out[key] = text(value);
      else if (key === 'src' || key === 'content') out[key] = source(value as Source);
      else if (key === 'children') out[key] = (value as readonly Node[]).map(restate);
      else if (Array.isArray(value)) out[key] = value.map((v) => (typeof v === 'string' ? text(v) : v));
    }
    return out as unknown as Node;
  };
  return { text: text(body), doc: restate(ast) as Document };
}
