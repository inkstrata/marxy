// config.toml opened in Source, where every line of it can be edited by hand: Settings' "Open config.toml in Source"
// and the menus of Settings' rows and its rail button. A config.toml not written yet is said, not made.
import type { AppHandle } from '../app-types.ts';
import { notify } from '../notices/index.ts';
import { appHandle } from './app-handle.ts';
import { notHere } from '../notices/not-here.ts';
import type { Command } from './registry.ts';

/** Opens config.toml in Source; says so when there is no file yet (changing a setting creates it). */
export async function editConfig(handle: AppHandle): Promise<void> {
  const shell = handle.shell;
  if (!shell.can.ownFolder) {
    notify({ kind: 'refused', text: notHere('ownFolder', 'config.toml was not opened') });
    return;
  }
  const { config } = await shell.configPaths();
  try {
    await shell.peekFile(config);
  } catch {
    notify({ kind: 'info', text: 'config.toml does not exist yet · changing a setting creates it', fades: true });
    return;
  }
  await handle.open(config);
  if (document.body.dataset.marxyMode !== 'source') await handle.toggleMode();
}

export function configCommands(): readonly Command[] {
  return [
    {
      id: 'config.edit',
      title: 'Edit config.toml in Source',
      group: 'view',
      needs: ['ownFolder'],
      when: () => appHandle() !== null,
      run: async (ctx) => {
        ctx.closePalette();
        const handle = appHandle();
        if (handle) await editConfig(handle);
      },
    },
  ];
}
