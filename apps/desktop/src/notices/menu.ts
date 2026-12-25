// A notice's menu: its buttons, copying its words, and Dismiss. Read from the pill as drawn (index.ts `noticeLine`), so
// each row presses the button it names and does exactly what that button does; Dismiss is the pill's own, Esc's.
import type { ContextMenu } from '../menu/context.ts';
import type { VerbMenuRow } from '../selection/verb-menu.ts';

/** The menu of the notice `target` is in, or undefined when it is in none. `copy` puts its words on the pasteboard. */
export function noticeMenu(target: Element, copy: (text: string) => void): ContextMenu | undefined {
  const line = target.closest<HTMLElement>('.marxy-notice');
  if (!line) return undefined;
  const text = line.querySelector('.marxy-notice-text')?.textContent ?? '';
  const rows: VerbMenuRow[] = [];
  line.querySelectorAll<HTMLButtonElement>('.marxy-notice-action').forEach((b, i) => {
    rows.push({ command: null, title: b.textContent ?? '', key: `notice.action.${i}`, group: 'do', run: () => b.click() });
  });
  if (text !== '') rows.push({ command: null, title: 'Copy its text', key: 'notice.copy', group: 'copy', run: () => copy(text) });
  const dismiss = line.querySelector<HTMLButtonElement>('.marxy-notice-dismiss');
  if (dismiss) rows.push({ command: null, title: 'Dismiss', key: 'notice.dismiss', chord: 'Escape', group: 'view', run: () => dismiss.click() });
  return { label: text, rows };
}
