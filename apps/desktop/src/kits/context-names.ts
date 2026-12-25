// What a file goes by, as a kit is given it: an agent's session by the title it gives itself, any other by its file's
// name. The index owns the titles; a kit says which rows are on screen and hears when a name changes.
import type { AppHandle } from '../app-types.ts';

export interface KitNames {
  /** The title of the session at `path`, or undefined when it goes by its file's name. */
  titleOf(path: string): string | undefined;
  /** A row for `path` is on screen, as `version` of the file: its title is read if it was not. Only for a file in a place. */
  ask(path: string, version: { readonly mtimeMs: number; readonly size: number }): void;
  /** `cb` is called when a name may have changed; returns the unsubscribe. */
  onChange(cb: () => void): () => void;
}

export const KIT_NAMES_KEYS = ['titleOf', 'ask', 'onChange'] as const satisfies readonly (keyof KitNames)[];

export function namesOf(handle: AppHandle, inPlace: (path: string) => boolean): KitNames {
  return Object.freeze({
    titleOf: (path: string) => handle.index.sessionTitle(path),
    ask(path: string, version: { readonly mtimeMs: number; readonly size: number }) {
      if (inPlace(path)) handle.index.askTitle(path, version);
    },
    onChange: (cb: () => void) => handle.index.subscribe(() => cb()),
  });
}
