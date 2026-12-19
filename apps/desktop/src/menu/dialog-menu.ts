// The menu of a sheet or a dialog shown modal (a transform's result, Replace, the Studio, the Line): its buttons, then
// Close. While one is up the window behind it cannot be acted on, so a right-click anywhere in it opens this, never the
// window's menu. Read from the dialog as drawn: each row presses one of its buttons, so the menu does what the button
// does; Close is Esc's, the dialog's own cancel, so the sheet closes the way it always does.
import type { ContextMenu } from './context.ts';
import type { VerbMenuRow } from '../selection/verb-menu.ts';

/** At most this many of a dialog's buttons; the menu's own cap is twelve, and a sheet's actions are a few. */
const BUTTONS_MAX = 8;

/** What a dialog's close button says: the Close row is that, so it is not a row twice. */
const CLOSE_WORDS = /^(close|cancel|esc|×|✕|done)$/i;

/** A dialog's name, as it gives it: its label, the element that labels it, or its first heading. */
function nameOf(dialog: HTMLDialogElement): string {
  const label = dialog.getAttribute('aria-label');
  if (label) return label;
  const by = dialog.getAttribute('aria-labelledby');
  const named = by ? dialog.ownerDocument.getElementById(by) : null;
  const text = (named ?? dialog.querySelector('h1, h2, h3'))?.textContent?.replace(/\s+/g, ' ').trim();
  return text || 'Sheet';
}

/** A button's words: what it shows, its key mark left out (the row is pressed, not keyed), else its accessible name. */
function wordsOf(b: HTMLButtonElement): string {
  let words = '';
  for (const n of b.childNodes) {
    if (n instanceof Element && (n.tagName === 'KBD' || /(^|-)key\b/.test(n.className))) continue;
    words += n.textContent ?? '';
  }
  return words.replace(/\s+/g, ' ').trim() || (b.getAttribute('aria-label') ?? '').trim();
}

/** The buttons a reader sees and can press, outside lists and tab rows (those are rows, not the sheet's actions). */
function pressable(buttons: Iterable<HTMLButtonElement>): HTMLButtonElement[] {
  const out: HTMLButtonElement[] = [];
  for (const b of buttons) {
    if (b.disabled || b.hidden || b.getAttribute('aria-disabled') === 'true' || b.closest('[hidden], [role="tablist"], [role="listbox"], [role="menu"], [role="tab"], [role="option"]')) continue;
    if (b.getClientRects().length === 0) continue; // scale: a sheet's own buttons, a handful, read once per right-click
    out.push(b);
  }
  return out;
}

/** Closes `dialog` as Esc would: its cancel, which a sheet answers by closing itself; closed here when none answers. */
function cancel(dialog: HTMLDialogElement): void {
  if (!dialog.open) return;
  const unheard = dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
  if (unheard && dialog.open) dialog.close();
}

/** The menu of `dialog`: its action buttons (a sheet's row of actions when it has one, else its buttons), then Close. */
export function dialogMenu(dialog: HTMLDialogElement): ContextMenu {
  const actions = pressable(dialog.querySelectorAll<HTMLButtonElement>('[class*="-actions"] button'));
  const buttons = actions.length > 0 ? actions : pressable(dialog.querySelectorAll<HTMLButtonElement>('button'));
  const rows: VerbMenuRow[] = [];
  const seen = new Set<string>();
  for (const b of buttons) {
    const title = wordsOf(b);
    if (!title || CLOSE_WORDS.test(title) || seen.has(title)) continue;
    seen.add(title);
    rows.push({ command: null, title, key: `dialog.button.${rows.length}`, group: 'do', run: () => b.click() });
    if (rows.length === BUTTONS_MAX) break;
  }
  rows.push({ command: null, title: 'Close', key: 'dialog.close', chord: 'Escape', group: 'view', run: () => cancel(dialog) });
  return { label: nameOf(dialog), rows };
}
