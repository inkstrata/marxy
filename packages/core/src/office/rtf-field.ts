// A field's instruction, read for the address a link names.

/** A HYPERLINK field's address, quoted or not; null for another field, or for a link to a place in the document (`\l`). */
export function hyperlinkOf(inst: string): string | null {
  const m = /^\s*HYPERLINK\b([\s\S]*)$/i.exec(inst);
  if (!m) return null;
  let rest = m[1]!;
  let href: string | null = null;
  while (rest.trim() !== '') {
    rest = rest.trimStart();
    // `\l`, `\o` and `\t` take a word after them; `\m` and `\n` stand alone.
    const sw = /^\\([lot])\s*(?:"[^"]*"|[^\s"\\]+)?|^\\([a-z])/i.exec(rest);
    if (sw) {
      if (sw[1]?.toLowerCase() === 'l') return null;
      rest = rest.slice(sw[0].length);
      continue;
    }
    const q = /^"([^"]*)"?|^(\S+)/.exec(rest)!;
    href ??= (q[1] ?? q[2] ?? '').trim();
    rest = rest.slice(q[0].length);
  }
  return href || null;
}
