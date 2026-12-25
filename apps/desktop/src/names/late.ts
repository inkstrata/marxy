// Names told after their blocks went on the page. A page opened far down has every block above that place put in at once, and
// one list or table can be a whole file: looking through all of that for names in the task that draws it held the page for a
// quarter of a second at 4 MB. Such blocks are owed instead, and each is told when it comes near the screen (marks.ts asks) or
// when the typesetter is about to set it, with its neighbours. Nothing goes through the rest at idle: a write to a page that
// long lays the whole of it out again, which costs more than the names do, so the writes are few.
//
// What telling late may not do is change text someone has a hold of. A paragraph is told before its lines are broken
// (`before`), since a name cut by a line break is no name, and the reader's selection and a highlight keep the characters
// they were on.
import { tellNames, type Cutting } from './written.ts';

/** The characters looked through in one go at most, about 10 ms of it: a block with more is told a part at a time. */
const AT_ONCE = 200_000;

/** The characters told on each side of a block that is told, about 3 ms of it: whoever asked for that one asks for these next. */
const BESIDE = 50_000;

/** What a block's parts can be. One with none of these, or with text of its own beside them, is told whole. */
const PARTS = ':scope > :is(ul, ol, li, dl, dt, dd, table, thead, tbody, tfoot, tr, td, th, blockquote, div, section, details, p, pre, h1, h2, h3, h4, h5, h6)';

export interface LateNames {
  /** The names of these blocks, about to go on the page, are told later. */
  owe(blocks: ParentNode): void;
  /** What of the page is still to be told, in parts short enough to be told in one go. */
  owed(): readonly Element[];
  /** Tells `unit`, one of `owed`, unless it was told meanwhile. */
  tell(unit: Element): void;
  /** Tells what is owed around `paragraphs` now: their lines are about to be set. */
  before(paragraphs: readonly Element[]): void;
  /** `near`, the parts of a page that says itself what is near (a table's rows), each told by the time it is given. */
  nearing(near: () => readonly Element[]): () => readonly Element[];
}

/** Whether `blocks` hold more text than is looked through in one go. */
export const tooLong = (blocks: Node): boolean => (blocks.textContent?.length ?? 0) > AT_ONCE;

export function createLateNames(page: HTMLElement): LateNames {
  const left = new Set<Element>();

  /** Owes the parts of `unit` in its place when it is too long to be told in one go; false when it is not, or has none. */
  const divide = (unit: Element): boolean => {
    if (!tooLong(unit) || unit.querySelector(PARTS) === null || [...unit.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && /\S/.test((n as Text).data))) return false;
    left.delete(unit);
    for (const part of unit.children) left.add(part);
    return true;
  };
  const tell = (unit: Element, cutting: Cutting): void => {
    if (!left.delete(unit)) return;
    tellNames(unit, cutting);
    for (const side of ['nextElementSibling', 'previousElementSibling'] as const) {
      let room = BESIDE;
      for (let at = unit[side]; at !== null && left.has(at) && (room -= at.textContent?.length ?? 0) > 0; at = at[side]) {
        left.delete(at);
        tellNames(at, cutting);
      }
    }
  };

  const late: LateNames = {
    owe(blocks) {
      for (const block of blocks.children) left.add(block);
    },
    owed() {
      // Its parts go to the end of the set, so they are looked at in turn. A block a change took off the page is let go.
      for (const unit of left) {
        if (!page.contains(unit)) left.delete(unit);
        else divide(unit);
      }
      return [...left];
    },
    tell(unit) {
      if (left.has(unit)) tell(unit, keepRanges(page.ownerDocument));
    },
    before(paragraphs) {
      let cutting: Cutting | null = null;
      for (const p of paragraphs) {
        // The owed block around it, then the part of that, until the paragraph is told or nothing around it is owed.
        for (let at: Element | null = p; at !== null && at !== page; ) {
          if (!left.has(at)) at = at.parentElement;
          else if (divide(at)) at = p;
          else {
            tell(at, (cutting ??= keepRanges(page.ownerDocument)));
            break;
          }
        }
      }
    },
    nearing: (near) => () => {
      const parts = near();
      if (left.size > 0) late.before(parts);
      return parts;
    },
  };
  return late;
}

/** Puts the ends of the reader's selection and of every highlight that were in a text node back on their characters, once pieces took its place.
 * Called before the first write: Chromium lays the page out to say that nothing is selected. */
function keepRanges(doc: Document): Cutting {
  const highlights = (doc.defaultView as (Window & { CSS?: { highlights?: Map<string, Set<AbstractRange>> } }) | null)?.CSS?.highlights;
  const ends = new Map<Node, { readonly offset: number; put(node: Node, offset: number): void }[]>();
  const note = (node: Node | null, offset: number, put: (node: Node, offset: number) => void): void => {
    if (node?.nodeType !== Node.TEXT_NODE) return;
    const held = ends.get(node);
    if (held) held.push({ offset, put });
    else ends.set(node, [{ offset, put }]);
  };
  // A selection is put back from both its ends at once, so one that runs backwards still does.
  const sel = doc.getSelection();
  if (sel !== null && sel.rangeCount > 0) {
    let [a, i, f, j] = [sel.anchorNode, sel.anchorOffset, sel.focusNode, sel.focusOffset];
    note(a, i, (n, o) => (([a, i] = [n, o]), sel.setBaseAndExtent(a!, i, f!, j)));
    note(f, j, (n, o) => (([f, j] = [n, o]), sel.setBaseAndExtent(a!, i, f!, j)));
  }
  // scale: the ranges painted now, read once for all that is told in one go
  for (const ranges of highlights?.values() ?? []) {
    for (const range of ranges) {
      if (!(range instanceof Range)) continue;
      note(range.startContainer, range.startOffset, (n, o) => range.setStart(n, o));
      note(range.endContainer, range.endOffset, (n, o) => range.setEnd(n, o));
    }
  }
  return (node) => {
    const held = ends.get(node);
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
