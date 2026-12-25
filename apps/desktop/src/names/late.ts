// Names told after their blocks went on the page. A page opened far down has every block above that place put in at once, and
// one list or table can be a whole file: looking through all of that for names in the task that draws it held the page for a
// quarter of a second at 4 MB. Such blocks are owed instead, and told a slice at a time at idle, nearest the reader first.
//
// What telling late may not do is change text someone has a hold of. A paragraph is told before the typesetter breaks its
// lines (`before`), since a name cut by a line break is no name; the reader's selection and a highlight keep the characters
// they were on; and whoever walked the page's text (find) is told once that it changed.
import { runSliced, type Slice } from '../scheduler/index.ts';
import { whenIdle } from '../startup/idle-work.ts';
import { tellNames, type Cutting } from './written.ts';

/** The characters looked through in one go at most, about 10 ms of it: a block with more is told a part at a time. */
const AT_ONCE = 200_000;

/** What a block's parts can be. One with none of these, or with text of its own beside them, is told whole. */
const PARTS = ':scope > :is(ul, ol, li, dl, dt, dd, table, thead, tbody, tfoot, tr, td, th, blockquote, div, section, details, p, pre, h1, h2, h3, h4, h5, h6)';

export interface LateNames {
  /** The names of these blocks, about to go on the page, are told later. */
  owe(blocks: ParentNode): void;
  /** Tells what is owed around `paragraphs` now: their lines are about to be set. */
  before(paragraphs: readonly Element[]): void;
  /** Resolves when nothing is owed. */
  told(): Promise<void>;
}

/** Whether `blocks` hold more text than is looked through in one go. */
export const tooLong = (blocks: Node): boolean => (blocks.textContent?.length ?? 0) > AT_ONCE;

/** `changed` is called once a run of late telling is over, if it put a name in `page`. */
export function createLateNames(page: HTMLElement, changed: () => void): LateNames {
  /** In the order they are told in. */
  const owed = new Set<Element>();
  let running: Promise<void> | null = null;
  let wrote = false;

  /** Tells `unit`, or owes its parts in its place when it is too long. */
  const tell = (unit: Element, cutting: Cutting): void => {
    owed.delete(unit);
    // One that left the page, or was put in and taken out again by a change, has no reader.
    if (!page.contains(unit)) return;
    if (tooLong(unit) && unit.querySelector(PARTS) !== null && ![...unit.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && /\S/.test((n as Text).data))) {
      for (const part of unit.children) owed.add(part);
    } else tellNames(unit, cutting);
  };

  const cutter = (): Cutting => {
    const keep = keepRanges(page.ownerDocument);
    return (node) => {
      wrote = true;
      return keep(node);
    };
  };

  const run = async (): Promise<void> => {
    await whenIdle(() => undefined);
    const step = (slice: Slice): 'more' | 'done' => {
      const cutting = cutter();
      while (owed.size > 0 && !slice.expired()) tell(owed.values().next().value!, cutting);
      return owed.size > 0 ? 'more' : 'done';
    };
    // Asked again with nothing awaited between: a block owed as the last slice resolves is not left behind.
    while (owed.size > 0) await runSliced(step, { lane: 'background' });
    running = null;
    if (!wrote) return;
    wrote = false;
    changed();
  };

  return {
    owe(blocks) {
      for (const block of blocks.children) owed.add(block);
      if (owed.size > 0) running ??= run();
    },
    before(paragraphs) {
      if (owed.size === 0) return;
      const cutting = cutter();
      for (const p of paragraphs) {
        // The owed block around it, then the part of it, until the paragraph is told or nothing around it is owed.
        for (let at: Element | null = p; at !== null && at !== page; ) {
          if (!owed.has(at)) at = at.parentElement;
          else {
            tell(at, cutting);
            at = p;
          }
        }
      }
    },
    told: () => running ?? Promise.resolve(),
  };
}

/** Puts the ends of the reader's selection and of every highlight that were in a text node back on their characters, once pieces took its place. */
function keepRanges(doc: Document): Cutting {
  const highlights = (doc.defaultView as (Window & { CSS?: { highlights?: Map<string, Set<AbstractRange>> } }) | null)?.CSS?.highlights;
  let ends: Map<Node, { readonly offset: number; put(node: Node, offset: number): void }[]> | null = null;
  const read = (): NonNullable<typeof ends> => {
    const at: NonNullable<typeof ends> = new Map();
    const note = (node: Node | null, offset: number, put: (node: Node, offset: number) => void): void => {
      if (node?.nodeType !== Node.TEXT_NODE) return;
      const held = at.get(node);
      if (held) held.push({ offset, put });
      else at.set(node, [{ offset, put }]);
    };
    // A selection is put back from both its ends at once, so one that runs backwards still does.
    const sel = doc.getSelection();
    if (sel !== null && sel.rangeCount > 0) {
      let [a, i, f, j] = [sel.anchorNode, sel.anchorOffset, sel.focusNode, sel.focusOffset];
      note(a, i, (n, o) => (([a, i] = [n, o]), sel.setBaseAndExtent(a!, i, f!, j)));
      note(f, j, (n, o) => (([f, j] = [n, o]), sel.setBaseAndExtent(a!, i, f!, j)));
    }
    // scale: the ranges painted now, once a slice
    for (const ranges of highlights?.values() ?? []) {
      for (const range of ranges) {
        if (!(range instanceof Range)) continue;
        note(range.startContainer, range.startOffset, (n, o) => range.setStart(n, o));
        note(range.endContainer, range.endOffset, (n, o) => range.setEnd(n, o));
      }
    }
    return at;
  };
  return (node) => {
    const held = (ends ??= read()).get(node);
    if (held === undefined) return undefined;
    return (pieces) => {
      for (const { offset, put } of held) {
        let left = offset;
        const piece = pieces.find((p) => left <= p.length || ((left -= p.length), false));
        if (piece !== undefined) put(piece, left);
      }
    };
  };
}
