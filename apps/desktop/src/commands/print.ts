// Print…: the page in front through the system's print dialog. What prints, and how it is set, is what the PDF form of
// Export prints, with the choices made there (export/whole-page.ts).
import { whyNotPrinted } from '../export/printable.ts';
import type { PrintChoices } from '../export/page.ts';
import type { ExportState } from '../left/panels/export.ts';
import { dismiss, notify } from '../notices/index.ts';
import { appHandle } from './app-handle.ts';
import type { Command } from './registry.ts';

/** A page is being read for a print: until it is with the system, another is not begun. */
let reading = false;

const whyNot = (): string | null => {
  if (reading) return 'A page is still being read to its end to print · its notice has Stop';
  const handle = appHandle();
  return handle ? whyNotPrinted(handle.panes().focused) : 'Nothing is open';
};

export function printCommands(): readonly Command[] {
  return [
    {
      id: 'document.print',
      title: 'Print…',
      group: 'document',
      when: () => whyNot() === null,
      unavailable: whyNot,
      async run() {
        const handle = appHandle();
        if (!handle || reading) return;
        reading = true;
        try {
          const pane = handle.panes().focused;
          const { printPage } = await import('../export/whole-page.ts');
          const { SET_AS } = await import('../export/page.ts');
          const set = (handle.frame().left.stateOf('export') as ExportState | undefined) ?? SET_AS;
          const choices: PrintChoices = { colours: set.look === 'worn' ? 'look' : 'paper', paper: set.paper, folds: set.folds, notes: set.notes, range: null };
          let notice = 0;
          const offer = (stop: (() => void) | null): void => {
            if (stop) notice = notify({ kind: 'info', text: 'Reading the page to its end before it prints', actions: [{ label: 'Stop', onClick: stop }] }, { pane: pane.host });
            else dismiss(notice);
          };
          await printPage({ pane, path: pane.path(), offer }, choices);
        } finally {
          reading = false;
        }
      },
    },
  ];
}
