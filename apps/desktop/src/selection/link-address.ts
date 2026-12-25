// What a selected link leads to, read from its node: the page's menu names it in its head and offers the verbs it can
// run (Go, Open in the browser, Copy address). Pure: nothing here follows a link or reads a file.
import { hasScheme } from '../names/link-target.ts';
import type { Selection } from './selection.ts';

/** Where a link leads: inside this document, to the web (or mail), to a file beside it, or by a scheme Marxy never opens. */
export type LinkKind = 'inside' | 'web' | 'file' | 'other';

/** The address of the selected link, as the document writes it; null when the selection is not a link. */
export function selectedLinkUrl(sel: Selection): string | null {
  if (sel.kind !== 'node' || sel.node.type !== 'link') return null;
  const url = sel.node.url.trim();
  return url === '' ? null : url;
}

export function linkKind(url: string): LinkKind {
  if (url.startsWith('#')) return 'inside';
  if (/^(https?:|mailto:)/i.test(url)) return 'web';
  return hasScheme(url) ? 'other' : 'file';
}

/** What a link is called in a head: `#install`, the host of a web address (or the mail address), a file's name. */
export function linkName(url: string): string {
  const kind = linkKind(url);
  if (kind === 'inside') return url;
  if (kind === 'web') {
    if (/^mailto:/i.test(url)) return url.slice('mailto:'.length).split('?')[0] || url;
    try {
      return new URL(url).host || url;
    } catch {
      return url;
    }
  }
  if (kind === 'other') return url;
  const path = url.split(/[?#]/)[0] ?? url;
  const name = path.split(/[\\/]/).filter((part) => part !== '').at(-1) ?? url;
  try {
    return decodeURIComponent(name);
  } catch {
    return name;
  }
}
