// config.toml read again while the app runs, by Settings or by a command that writes a key: what it asks of Lockdown.
import type { Shell } from '@marxy/shell-api';
import { notify } from './notices/index.ts';

/** config.toml, read again while the app runs, asks for Lockdown: it comes on now. A file that no longer asks turns nothing off. */
export function heedLockdown(shell: Pick<Shell, 'lockdown' | 'lockDown'>, config: { readonly lockdown: boolean }): void {
  if (!config.lockdown || shell.lockdown.why !== null) return;
  void shell.lockDown().catch((e: unknown) => {
    notify({ kind: 'error', text: `Lockdown could not be turned on now · ${e instanceof Error ? e.message : String(e)} · config.toml asks for it, so it is on from the next start.` });
  });
}
