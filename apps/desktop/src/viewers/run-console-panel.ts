// The running page's console in the Side: one row for each thing the page said or was refused, oldest first, the newest in view.
// Given the console of the page that runs (`run-console.ts`); it holds nothing of its own and lets go of what it listened to.
import { el } from '../frame/dom.ts';
import type { SidePanelDef } from '../kits/context-side.ts';
import type { PageConsole } from './run-console.ts';

const LABEL = { log: 'log', info: 'info', debug: 'debug', warn: 'warning', error: 'error', asked: 'dialog', refused: 'refused' } as const;

export function consolePanel(pageConsole: PageConsole, name: string): SidePanelDef {
  return {
    title: 'Page console',
    mount(column) {
      const root = el('div', 'marxy-pageconsole');
      const head = el('p', 'marxy-pageconsole-head');
      const list = el('ul', 'marxy-pageconsole-list');
      list.setAttribute('role', 'log');
      list.setAttribute('aria-label', `${name}: what it said`);
      const clear = el('button', 'marxy-linkish', 'Clear');
      clear.type = 'button';
      clear.addEventListener('click', () => pageConsole.clear());
      root.append(head, list, clear);
      column.append(root);
      const draw = (): void => {
        const entries = pageConsole.entries();
        const cut = pageConsole.dropped();
        head.textContent = entries.length === 0 ? `${name} has said nothing, and been refused nothing, since it started.` : `${name}, since it started. What it says is its own account.`;
        const rows = entries.map((e) => {
          const row = el('li', `marxy-pageconsole-row marxy-pageconsole-${e.kind}`);
          row.append(el('b', '', LABEL[e.kind]), ' ', el('span', '', e.text));
          return row;
        });
        if (cut > 0) rows.unshift(el('li', 'marxy-pageconsole-row', `${cut} older ${cut === 1 ? 'line was' : 'lines were'} let go.`));
        list.replaceChildren(...rows); // scale: at most KEPT + 1 rows, so the spread is bounded
        list.lastElementChild?.scrollIntoView?.({ block: 'nearest' });
        clear.hidden = entries.length === 0;
      };
      draw();
      return pageConsole.onChange(draw);
    },
  };
}
