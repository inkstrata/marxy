// The menu of a sheet or a dialog (a transform's result, Replace, Export, the look at hand, the Line): its buttons, then
// Close. A right-click anywhere in one opens this, never the window's menu. Read from the dialog as drawn: each row
// presses one of its buttons, so the menu does what the button does; Close is Esc's, the dialog's own cancel, or the close
// button of a sheet made of a `div`, so each closes the way it always does.
import type { ContextMenu } from './context.ts';
import type { VerbMenuRow } from '../selection/verb-menu.ts';

/** At most this many of a dialog's buttons; the menu's own cap is twelve, and a sheet's actions are a few. */
const BUTTONS_MAX = 8;

/** What a dialog's close button says: the Close row is that, so it is not a row twice. */
const CLOSE_WORDS = /^(close|cancel|esc|×|✕)$/i;

const isDialog = (el: HTMLElement): el is HTMLDialogElement => el.tagName === 'DIALOG';

/** A dialog's name, as it gives it: its label, the element that labels it, or its first heading. */
function nameOf(sheet: HTMLElement): string {
  const label = sheet.getAttribute('aria-label');
  if (label) return label;
  const by = sheet.getAttribute('aria-labelledby');
  const named = by ? sheet.ownerDocument.getElementById(by) : null;
  const text = (named ?? sheet.querySelector('h1, h2, h3'))?.textContent?.replace(/\s+/g, ' ').trim();
  return text || 'Sheet';
}

/** A button's words: what it shows, its key mark left out (the row is pressed, not keyed); a mark with no words (`−`), its accessible name. */
function wordsOf(b: HTMLButtonElement): string {
  let words = '';
  for (const n of b.childNodes) {
    if (n instanceof Element && (n.tagName === 'KBD' || /(^|-)key\b/.test(n.className))) continue;
    words += n.textContent ?? '';
  }
  words = words.replace(/\s+/g, ' ').trim();
  return /[\p{L}\p{N}]/u.test(words) ? words : (b.getAttribute('aria-label') ?? '').trim() || words;
}

/** What is a row of its own or a setting's choice, not an action of the sheet. */
const NOT_ACTIONS = '[hidden], [role="tablist"], [role="listbox"], [role="menu"], [role="radiogroup"], [aria-pressed], [aria-checked]';

/** The buttons a reader sees and can press. */
function pressable(buttons: Iterable<HTMLButtonElement>): HTMLButtonElement[] {
  const out: HTMLButtonElement[] = [];
  for (const b of buttons) {
    if (b.disabled || b.getAttribute('aria-disabled') === 'true' || b.closest(NOT_ACTIONS)) continue;
    if (b.getClientRects().length === 0) continue; // scale: a sheet's own buttons, a handful, read once per right-click
    out.push(b);
  }
  return out;
}

/** What closes `sheet` as Esc would, or null: a dialog's cancel, which a sheet answers by closing itself (closed here when none answers); else its close button. */
function closerOf(sheet: HTMLElement): (() => void) | null {
  if (isDialog(sheet)) {
    return () => {
      if (!sheet.open) return;
      const unheard = sheet.dispatchEvent(new Event('cancel', { cancelable: true }));
      if (unheard && sheet.open) sheet.close();
    };
  }
  const button = [...sheet.querySelectorAll<HTMLButtonElement>('button')].find((b) => CLOSE_WORDS.test(wordsOf(b)));
  return button ? () => button.click() : null;
}

/** The menu of `sheet`: the buttons of its row of actions when it has one, else its buttons, then Close. */
export function dialogMenu(sheet: HTMLElement): ContextMenu {
  const actions = pressable(sheet.querySelectorAll<HTMLButtonElement>('[class*="-actions"] button, [class*="-buttons"] button'));
  const buttons = actions.length > 0 ? actions : pressable(sheet.querySelectorAll<HTMLButtonElement>('button'));
  const rows: VerbMenuRow[] = [];
  const seen = new Set<string>();
  for (const b of buttons) {
    const title = wordsOf(b);
    if (!title || CLOSE_WORDS.test(title) || seen.has(title)) continue;
    seen.add(title);
    rows.push({ command: null, title, key: `dialog.button.${rows.length}`, group: 'do', run: () => b.click() });
    if (rows.length === BUTTONS_MAX) break;
  }
  const close = closerOf(sheet);
  if (close) rows.push({ command: null, title: 'Close', key: 'dialog.close', chord: 'Escape', group: 'view', run: close });
  return { label: nameOf(sheet), rows };
}
