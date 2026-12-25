// Lockdown's row in Settings: what is said beside the switch, and a config.toml read again that asks for it. The switch shows
// what the file says, which the next start reads; whether Lockdown is on now is the shell's to say, and it only comes on.
import type { LockdownState, Shell } from '@marxy/shell-api';
import { notify } from '../notices/index.ts';

/** What Settings knows of Lockdown: why it is on, what config.toml says, and whether config.toml could be read at all. */
export interface LockdownRow {
  readonly why: LockdownState['why'];
  readonly asked: boolean;
  readonly unparseable: boolean;
}

/** Whether the switch is on: as the file has it, or as Lockdown is where the file cannot say. */
export const lockdownShownOn = (r: LockdownRow): boolean => (r.unparseable ? r.why !== null : r.asked);

/** The line under the row where the switch alone would mislead, or null. */
export function lockdownSays(r: LockdownRow): string | null {
  if (r.unparseable) {
    return r.why === null
      ? 'Marxy starts with Lockdown on while config.toml cannot be read.'
      : 'On, and on at each start until config.toml can be read: it may have asked for Lockdown.';
  }
  if (r.why === null || r.asked) return null;
  return r.why === 'unreadable'
    ? 'Still on until Marxy closes: config.toml could not be read when Marxy started. The next start reads it again.'
    : 'Still on until Marxy closes. Off from the next start.';
}

/** The question before it is turned off, asked once. */
export const LOCKDOWN_OFF_ASK =
  'Turn Lockdown off? From the next start, links open again, images may be fetched when you ask, other programs and your own commands may be started, and the HTML you allowed is shown. Until Marxy closes, Lockdown stays on.';

/** config.toml, read again while the app runs, asks for Lockdown: it comes on now. A file that no longer asks turns nothing off. */
export function heedLockdown(shell: Pick<Shell, 'lockdown' | 'lockDown'>, config: { readonly lockdown: boolean }): void {
  if (!config.lockdown || shell.lockdown.why !== null) return;
  void shell.lockDown().catch((e: unknown) => {
    notify({ kind: 'error', text: `Lockdown could not be turned on now · ${e instanceof Error ? e.message : String(e)} · config.toml asks for it, so it is on from the next start.` });
  });
}
