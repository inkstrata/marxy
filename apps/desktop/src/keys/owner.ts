// Who has the keyboard now: the one answer to ask before taking a key that may belong to something over the page. A surface
// that takes the keyboard says so by what it is (a `<dialog>` that is open, a `role="dialog"` with `aria-modal="true"`, a
// `role="menu"`) and is found here, so a handler needs no selector of its own (`docs/keys.md` names those that still have
// one). Read from the document in one walk, when a key is pressed; nothing is kept, so nothing can be left behind by a
// surface that goes.

/**
 * What holds the keyboard over the page: the Line; a sheet, any other open `<dialog>` (a transform's result, Replace, the
 * look at hand); or a modal the page made of a `div` (Export's), under which no command runs at all.
 */
export type DialogOver = 'line' | 'sheet' | 'modal';

/** The Line's own dialog, always in the page and open only while the Line is. */
const LINE_ID = 'marxy-palette';

// A sheet that is a `<dialog>` keeps `aria-modal` after it closes, so a `<dialog>` counts by `open` alone.
const DIALOGS = 'dialog[open], [role="dialog"][aria-modal="true"]:not(dialog)';

/**
 * The dialog on top of `found`: a modal before any `<dialog>`; of several open `<dialog>`s, the one with the focus (the Line
 * summoned over the look at hand, which stays open under it); where none has it, a sheet before the Line.
 */
function topOf(found: Iterable<Element>, focus: Element | null): Element | null {
  let top: Element | null = null;
  for (const el of found) {
    if (!isDialogElement(el)) return el;
    if (top !== null && focus !== null && top.contains(focus)) continue;
    if (top === null || el.contains(focus) || top.id === LINE_ID) top = el;
  }
  return top;
}

const isDialogElement = (el: Element): el is HTMLDialogElement => el.tagName.toLowerCase() === 'dialog';

function nameOf(dialog: Element | null): DialogOver | null {
  if (dialog === null) return null;
  if (!isDialogElement(dialog)) return 'modal';
  return dialog.id === LINE_ID ? 'line' : 'sheet';
}

/** The dialog that has the keyboard, whether or not a menu is open over it. */
export function dialogOver(doc: Document = document): DialogOver | null {
  return nameOf(topOf(doc.querySelectorAll(DIALOGS), doc.activeElement));
}

/** Who has the keyboard: an open menu, else the dialog that is up, else the page (and what in it has the focus). */
export function keyOwner(doc: Document = document): 'menu' | DialogOver | 'page' {
  const dialogs: Element[] = [];
  for (const el of doc.querySelectorAll(`${DIALOGS}, [role="menu"]`)) {
    if (el.getAttribute('role') === 'menu') return 'menu';
    dialogs.push(el);
  }
  return nameOf(topOf(dialogs, doc.activeElement)) ?? 'page';
}

/** The dialog `el` is in, if that is one with the keyboard: a press or a key there is the dialog's, not the page's behind it. */
export function dialogAround(el: Element): HTMLElement | null {
  return el.closest<HTMLElement>(DIALOGS);
}

/**
 * The open `<dialog>` on top, which what opens over it must be drawn inside: a modal one is in the top layer and makes the
 * rest of the window inert. Null where the body will do, over the page and over a modal made of a `div`.
 */
export function layerOver(doc: Document = document): HTMLDialogElement | null {
  const top = topOf(doc.querySelectorAll(DIALOGS), doc.activeElement);
  return top !== null && isDialogElement(top) ? top : null;
}
