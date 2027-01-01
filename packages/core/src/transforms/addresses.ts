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
const TAG = /<(a|img)\b([^>]*?)\s(?:href|src)="([^"]*)"/g;

/**
 * Where each `<a` stands in a piece of HTML, carried through the sanitiser, whose output says nothing of places: written
 * first in the tag, as a title, where the tag has no say over it. One that fell inside a value is taken out of it again.
 */
const marked = (html: string): string => html.replace(/<a(?=[\s/>])/gi, (tag, at: number) => `${tag} title=@${at} `);
const MARK = /(?: |%20)title=@\d+(?: |%20)/g;

/** What the walk tells of a page: each link with its node (the HTML's own, for one written there) and the lines below that node's first it is on. */
interface Sink {
  link(url: string, node: Node, below: number): void;
  picture?(url: string): void;
  words?(text: string): void;
}

/** The one walk of a page for what it points to, in its order. */
function eachAddress(document: Document, to: Sink): void {
  // As the page has it: a link the sanitiser takes out is on no page to be followed.
  const markup = (node: Node, raw: string): void => {
    if (!to.words && !/<a[\s/]/i.test(raw)) return;
    const { html } = sanitizeHtml(marked(raw));
    let line = 0;
    let read = 0;
    for (const m of html.matchAll(TAG)) {
      const url = decodeAttributeReferences(m[3]!.replace(MARK, ''));
      if (m[1] === 'a') {
        const at = Number(/^ title="@(\d+)"/.exec(m[2]!)?.[1] ?? read);
        line += raw.slice(read, at).match(/\r\n?|\n/g)?.length ?? 0;
        read = Math.max(read, at);
        to.link(url, node, line);
      } else to.picture?.(url);
    }
    to.words?.(html.replace(/<[^>]*>/g, ' '));
  };
  let linkEnd = 0;
  walk(document, (node: Node) => {
    switch (node.type) {
      case 'link':
        to.link(node.url, node, 0);
        linkEnd = node.src.end;
        break;
      case 'image':
        to.picture?.(node.url);
        break;
      case 'html':
      case 'htmlBlock':
        markup(node, node.value);
        break;
      case 'text':
      case 'code':
      case 'codeBlock':
      case 'frontmatter':
        // A link's words are not a second address: it leads where its own says, or nowhere.
        if (node.src.start >= linkEnd) to.words?.(node.value);
    }
  });
}

/** What `document` points to. */
export function addressesIn(document: Document): Addresses {
  const links = new Set<string>();
  const pictures = new Set<string>();
  const written = new Set<string>();
  eachAddress(document, {
    link: (url) => void links.add(url),
    picture: (url) => void pictures.add(url),
    words: (text) => {
      for (const m of text.matchAll(PATH)) written.add(m[1]!);
    },
  });
  return { links: [...links], pictures: [...pictures], written: [...written] };
}

/** A link of a page, where it is written. */
export interface LinkWritten {
  readonly url: string;
  /** Its node: a link of the page's Markdown, or the piece of HTML it is in. */
  readonly node: Node;
  /** How many lines below the start of its node it is: a block of HTML may hold many. */
  readonly below: number;
}

/** Every link a page has to follow, in its order, as often as it is written. */
export function linksIn(document: Document): LinkWritten[] {
  const out: LinkWritten[] = [];
  eachAddress(document, { link: (url, node, below) => void out.push({ url, node, below }) });
  return out;
}

/** What a page with no mark a link could start with points to, and no parse to make; null when it has to be parsed. */
export function addressesInPlain(text: string): Addresses | null {
  if (/[[<]/.test(text)) return null;
  return { links: [], pictures: [], written: [...new Set(Array.from(text.matchAll(PATH), (m) => m[1]!))] };
}

/** An `id`, or the older `name`, that a piece of HTML gives something. */
const NAMED = /\s(?:id|name)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/gi;

/** The names a page's own HTML gives its places (`<a id="setup"></a>`), which a link's fragment may lead to besides the headings. */
export function anchorsIn(document: Document): Set<string> {
  const names = new Set<string>();
  walk(document, (node: Node) => {
    if (node.type !== 'html' && node.type !== 'htmlBlock') return;
    for (const m of node.value.matchAll(NAMED)) names.add(decodeAttributeReferences(m[1] ?? m[2] ?? m[3]!));
  });
  return names;
}
