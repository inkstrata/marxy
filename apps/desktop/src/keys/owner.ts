// Who has the keyboard now: the one answer every handler asks before it takes a key that may belong to something over the
// page. A surface that takes the keyboard says so by what it is (a `<dialog>` that is open, a `role="dialog"` with
// `aria-modal="true"`, a `role="menu"`) and is found here; no handler looks for one with a selector of its own. Read from
// the document in one walk, when a key is pressed; nothing is kept, so nothing can be left behind by a surface that goes.

/**
 * What holds the keyboard over the page: the Line; a sheet, any other open `<dialog>` (a transform's result, Replace, the
 * look at hand); or a modal the page made of a `div` (Export's), under which no command runs at all.
 */
export type DialogOver = 'line' | 'sheet' | 'modal';

/** The Line's own dialog, always in the page and open only while the Line is. */
const LINE_ID = 'marxy-palette';

// A sheet that is a `<dialog>` keeps `aria-modal` after it closes, so a `<dialog>` counts by `open` alone.
const DIALOGS = 'dialog[open], [role="dialog"][aria-modal="true"]:not(dialog)';

function dialogOf(found: Iterable<Element>): DialogOver | null {
  let over: DialogOver | null = null;
  for (const el of found) {
    if (el.tagName.toLowerCase() !== 'dialog') return 'modal';
    if (el.id !== LINE_ID) over = 'sheet';
    else over ??= 'line';
  }
  return over;
}

/** The dialog that has the keyboard, whether or not a menu is open over it: a modal before a sheet, a sheet before the Line. */
export function dialogOver(doc: Document = document): DialogOver | null {
  return dialogOf(doc.querySelectorAll(DIALOGS));
}

/** Who has the keyboard: an open menu, else the dialog that is up, else the page (and what in it has the focus). */
export function keyOwner(doc: Document = document): 'menu' | DialogOver | 'page' {
  const dialogs: Element[] = [];
  for (const el of doc.querySelectorAll(`${DIALOGS}, [role="menu"]`)) {
    if (el.getAttribute('role') === 'menu') return 'menu';
    dialogs.push(el);
  }
  return dialogOf(dialogs) ?? 'page';
}
