// A web or mail address followed, for every page that shows one: handed to the program the system opens it in, on the
// reader's press. Where Marxy may not (`shell.can.openLinks`), the notice says so and offers the address to copy.
import type { AppShell } from '../app-types.ts';
import { fileEnvOf } from '../files/env-of.ts';
import { dismiss, notify } from '../notices/index.ts';
import { appHandle } from './app-handle.ts';
import { notHere } from '../notices/not-here.ts';

/** An address in a notice: its start, for one longer than a line. */
const shown = (href: string): string => (href.length > 80 ? `${href.slice(0, 79)}…` : href);

export async function openWebLink(shell: Pick<AppShell, 'can' | 'openExternal'>, href: string, pane?: HTMLElement): Promise<void> {
  const instead = (kind: 'refused' | 'error', text: string): void => {
    const line = notify(
      {
        kind,
        text,
        actions: [
          {
            label: 'Copy the address',
            onClick: () => {
              dismiss(line);
              const handle = appHandle();
              if (handle) fileEnvOf(handle).copy(href, 'Copied the address');
            },
          },
        ],
      },
      { pane },
    );
  };
  const refuse = (): void => instead('refused', notHere('openLinks', `nothing was opened · the link goes to ${shown(href)}`));
  if (!shell.can.openLinks) return refuse();
  try {
    await shell.openExternal(href);
  } catch (e) {
    // The answer can turn to no between the look and the call.
    if ((e as { code?: unknown } | null)?.code === 'unsupported') return refuse();
    instead('error', `${shown(href)} could not be opened: ${e instanceof Error ? e.message : String(e)}`);
  }
}
