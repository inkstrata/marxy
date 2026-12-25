// Whether a file's head is a mail message's: read from the bytes when the name says nothing. Light on purpose: the
// open path asks it of an entry held in memory. Pure.
import { lfLinesOf } from '../util/text.ts';

/** Whether `bytes` open like a message: a run of header lines that names a sender and something only mail carries. */
export function looksLikeMessage(head: Uint8Array): boolean {
  let text = '';
  // A byte-order mark before the first header is no part of it.
  const start = head[0] === 0xef && head[1] === 0xbb && head[2] === 0xbf ? 3 : 0;
  for (const b of head.subarray(start, 8192)) text += String.fromCharCode(b);
  const block = text.split(/\r?\n\r?\n/, 1)[0] ?? '';
  const lines = lfLinesOf(block);
  if (lines.length < 3) return false;
  const names = new Set<string>();
  for (const line of lines) {
    if (/^[ \t]/.test(line)) continue;
    const m = /^([\x21-\x39\x3b-\x7e]+):/.exec(line);
    if (!m) return false;
    names.add(m[1]!.toLowerCase());
  }
  const mailOnly = ['received', 'return-path', 'message-id', 'mime-version', 'subject', 'date', 'to', 'delivered-to'].filter((n) => names.has(n)).length;
  return names.has('from') && mailOnly >= 2;
}
