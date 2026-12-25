// What a Markdown page points to, as its author wrote it: the addresses of its links and of its pictures, and the paths
// written in its words. Read from the parse, so a link is a link however it is spelled (in angle brackets, with a title, by
// reference, in the page's own HTML) and what looks like one in code is none. Where an address leads is not asked here.
import type { Document, Node } from '../contracts/ast.ts';
import { decodeAttributeReferences } from '../sanitize/escape.ts';
import { sanitizeHtml } from '../sanitize/sanitize-html.ts';
import { walk } from './prose.ts';

/** Each address or path once, in the order of the page. */
export interface Addresses {
  readonly links: readonly string[];
  readonly pictures: readonly string[];
  /** Paths written in the words or in code (`src/main.rs`, without the line it cites): a folder and an extension, or it is a word. */
  readonly written: readonly string[];
}

const PATH = /(?:^|[\s`'"(])((?:[\w.-]+\/)+[\w.-]+\.[A-Za-z0-9]{1,8})/gm;

/** A link or a picture in the sanitiser's output, where every value is in double quotes and holds no `<`, `>` or `"`. */
const TAG = /<(a|img)\b[^>]*?\s(?:href|src)="([^"]*)"/g;

/** What `document` points to. */
export function addressesIn(document: Document): Addresses {
  const links = new Set<string>();
  const pictures = new Set<string>();
  const written = new Set<string>();
  const words = (text: string): void => {
    for (const m of text.matchAll(PATH)) written.add(m[1]!);
  };
  // As the page has it: a link the sanitiser takes out is on no page to be followed.
  const markup = (raw: string): void => {
    const { html } = sanitizeHtml(raw);
    for (const m of html.matchAll(TAG)) (m[1] === 'a' ? links : pictures).add(decodeAttributeReferences(m[2]!));
    words(html.replace(/<[^>]*>/g, ' '));
  };
  let linkEnd = 0;
  walk(document, (node: Node) => {
    switch (node.type) {
      case 'link':
        links.add(node.url);
        linkEnd = node.src.end;
        break;
      case 'image':
        pictures.add(node.url);
        break;
      case 'html':
      case 'htmlBlock':
        markup(node.value);
        break;
      case 'text':
      case 'code':
      case 'codeBlock':
      case 'frontmatter':
        // A link's words are not a second address: it leads where its own says, or nowhere.
        if (node.src.start >= linkEnd) words(node.value);
    }
  });
  return { links: [...links], pictures: [...pictures], written: [...written] };
}

/** What a page with no mark a link could start with points to, and no parse to make; null when it has to be parsed. */
export function addressesInPlain(text: string): Addresses | null {
  if (/[[<]/.test(text)) return null;
  return { links: [], pictures: [], written: [...new Set(Array.from(text.matchAll(PATH), (m) => m[1]!))] };
}
