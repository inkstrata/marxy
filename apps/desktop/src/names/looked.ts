// Following a page's links and names ahead of the reader, for a list that says of each what a click would do (the Links
// panel): the same question a click asks (follow.ts), asked of the disk a few at a time and kept, since the index holds
// neither a file git ignores nor a folder that is no place's. What was heard is told until it is heard again: a list is
// never taken back to not knowing.
import { followLinkFrom, followNameFrom, type Answer, type Names } from './follow.ts';
import type { FilesHere } from './leads-to.ts';
import { NOT_THERE } from './there.ts';

/** A link's address, or a name written in the text: the two are followed by different rules. */
export interface Asked {
  readonly by: 'link' | 'name';
  readonly written: string;
}

/** The files of `doc` heard about so far. */
export interface Looked {
  /** What following `asked` came to when it was last looked at; undefined when it has not been. */
  at(asked: Asked): Answer | undefined;
  /** Goes up whenever an answer is new or another than it was. */
  readonly turn: number;
}

/** How many are asked about at once: enough that a page's are heard within a moment, few enough that a click's own look is not behind a queue. */
const AT_ONCE = 8;
/** How long an answer stands before a list drawn again asks anew: nothing says of a folder that is not watched that it changed. */
const STANDS_MS = 10_000;
/** The most pages kept. */
const PAGES = 40;

interface Page {
  readonly heard: Map<string, { answer: Answer; of: FilesHere; when: number }>;
  turn: number;
}
const pages = new WeakMap<Names, Map<string, Page>>();

const keyOf = (a: Asked): string => `${a.by}:${a.written}`;

function pageOf(names: Names, doc: string): Page {
  let of = pages.get(names);
  if (!of) pages.set(names, (of = new Map()));
  const page = of.get(doc) ?? { heard: new Map(), turn: 0 };
  // The page last asked about is the last to go.
  of.delete(doc);
  of.set(doc, page);
  if (of.size > PAGES) of.delete(of.keys().next().value!);
  return page;
}

export function lookedFrom(names: Names, doc: string): Looked {
  const page = pageOf(names, doc);
  return { at: (asked) => page.heard.get(keyOf(asked))?.answer, turn: page.turn };
}

/** Those of `asks` not looked at yet, or not since the files here changed or a while ago. */
export function notLooked(names: Names, doc: string, asks: readonly Asked[]): Asked[] {
  const { heard } = pageOf(names, doc);
  const here = names.here();
  const now = Date.now();
  return asks.filter((a) => {
    const had = heard.get(keyOf(a));
    return had === undefined || had.of !== here || now - had.when > STANDS_MS;
  });
}

/**
 * `names` with a disk that is asked where files are and never for what is in them: reading a file that is kept online would
 * fetch it, and a list is no reason to. So a file no one may read is told as there, and a click says that it is not to be read.
 */
export function unread(names: Names, root: string): Names {
  const { shell } = names;
  const top = shell.realPath(root);
  // Its failure is each look's to hear.
  top.catch(() => {});
  return { ...names, shell: { realPath: (p) => (p === root ? top : shell.realPath(p)), stat: (p) => shell.stat(p), readHead: async () => new Uint8Array(0) } };
}

/** Looks at where each of `asks`, in `doc`, leads: none is opened. `stale` ends it between two turns. */
export async function lookAhead(names: Names, doc: string, asks: readonly Asked[], stale: () => boolean): Promise<void> {
  if (asks.length === 0) return;
  const page = pageOf(names, doc);
  const by = unread(names, await names.rootSoon(doc));
  for (let i = 0; i < asks.length && !stale(); i += AT_ONCE) {
    const of = names.here();
    await Promise.all(
      asks.slice(i, i + AT_ONCE).map(async (a) => {
        const follow = a.by === 'link' ? followLinkFrom : followNameFrom;
        // A look that fails altogether found nothing, as a click's would open nothing.
        const answer = await follow(by, doc, a.written).catch((): Answer => ({ kind: 'none', say: NOT_THERE }));
        const had = page.heard.get(keyOf(a))?.answer;
        if (had === undefined || JSON.stringify(had) !== JSON.stringify(answer)) page.turn++;
        page.heard.set(keyOf(a), { answer, of, when: Date.now() });
      }),
    );
  }
}
