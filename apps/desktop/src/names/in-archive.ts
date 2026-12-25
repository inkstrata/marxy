// Where a link in a file held in an archive leads: another entry of that archive, and the line it cites. An archive's page
// names its entries by their path in it and has no folder on the disk, so nothing here is looked for anywhere else.
import { lineFragment, opensWithScheme } from '@marxy/core';
import { citedLine } from './follow.ts';

/** `href` of a link in entry `name`, as the archive's entry it names; null when it leaves the archive or names the web. */
export function entryNamed(name: string, href: string): { readonly name: string; readonly line?: number } | null {
  if (href === '' || opensWithScheme(href) || /^[/#\\]/.test(href)) return null;
  const cited = citedLine(href);
  let target: string;
  try {
    target = decodeURIComponent((cited?.bare ?? href).replace(/[?#].*$/, ''));
  } catch {
    return null;
  }
  const out = name.split('/').slice(0, -1);
  for (const seg of target.split('/')) {
    if (seg === '' || seg === '.') continue;
    if (seg === '..') {
      if (out.length === 0) return null;
      out.pop();
    } else out.push(seg);
  }
  if (out.length === 0) return null;
  const line = cited === null ? undefined : lineFragment(cited.fragment);
  return { name: out.join('/'), ...(line === undefined ? {} : { line }) };
}
