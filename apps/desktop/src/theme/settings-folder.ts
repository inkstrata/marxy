// The settings folder while Marxy runs: the one watch over config.toml, look.toml and the reader's own looks, for the two
// that read them (theme/config-file.ts, look/store.ts). It says that a file may have changed and no more: who reads it knows
// what it last read or wrote there, so Marxy's own write is told from another program's by what the file holds.
import { dirname, sameFilePath } from '@marxy/core';
import { LOOKS_DIR, LOOK_STATE_FILE } from '@marxy/theme';
import { joinPath } from '@marxy/core/src/index-model/paths.ts';
import type { AppShell, OwnFolderShell, RunningShell } from '../app-types.ts';

/** A save is several events, and some are of a file half written: it is read this long after the last of them. */
const QUIET_MS = 100;

export type SettingsFile = 'config' | 'looks';

export interface SettingsFolder {
  /** Calls `cb` a moment after `file` (`looks`: look.toml, or a look beside it) was written by anyone; returns what stops it. */
  hear(file: SettingsFile, cb: () => void): () => void;
  /** Watches the folder from now on. A folder not made yet is watched once Marxy has written in it. */
  follow(): Promise<void>;
  stop(): void;
}

type FolderShell = Pick<AppShell, 'watch'> & OwnFolderShell & Partial<Pick<RunningShell, 'onWritten'>>;

export function createSettingsFolder(shell: FolderShell): SettingsFolder {
  const heard: Record<SettingsFile, Set<() => void>> = { config: new Set(), looks: new Set() };
  const quiet = new Map<SettingsFile, ReturnType<typeof setTimeout>>();
  const watches = new Map<string, { close(): void }>();
  let config = '';
  let stopped = false;
  let starting: Promise<void> | null = null;

  const looksDir = (): string => joinPath(dirname(config), LOOKS_DIR);

  /** Which of the settings `path` is. By file, not by letter: one file can be spelled with `\` or `/`, and in more than one case. */
  function fileAt(path: string): SettingsFile | null {
    if (config === '') return null;
    if (sameFilePath(path, config)) return 'config';
    if (sameFilePath(path, joinPath(dirname(config), LOOK_STATE_FILE))) return 'looks';
    return path.endsWith('.look.toml') && sameFilePath(dirname(path), looksDir()) ? 'looks' : null;
  }

  function touched(paths: readonly string[]): void {
    if (stopped) return;
    for (const file of new Set(paths.map(fileAt))) {
      if (file === null) continue;
      clearTimeout(quiet.get(file));
      quiet.set(file, setTimeout(() => {
        for (const cb of [...heard[file]]) cb();
      }, QUIET_MS));
    }
  }

  /** A folder not made yet, or one that cannot be watched, is not followed: what is written over is read first all the same. */
  async function watch(dir: string): Promise<void> {
    if (stopped || watches.has(dir)) return;
    try {
      const handle = await shell.watch(dir, (events) => touched(events.flatMap((e) => (e.to === undefined ? [e.path] : [e.path, e.to]))));
      if (stopped) handle.close();
      else watches.set(dir, handle);
    } catch {
      /* tried again when Marxy next writes here */
    }
  }

  async function start(): Promise<void> {
    if (!shell.can.ownFolder) return;
    config = (await shell.configPaths().catch(() => ({ config: '' }))).config;
    if (config === '') return;
    await watch(dirname(config));
    await watch(looksDir());
  }

  const follow = (): Promise<void> => (starting ??= start().finally(() => (starting = null)));

  // Marxy's own write of a whole file (config.toml saved in Source) is heard here too, and the first makes the folder.
  const offWritten = shell.onWritten?.((path) => {
    const file = fileAt(path);
    if (file === null) return;
    touched([path]);
    if (watches.size < 2) void follow();
  });

  return {
    hear(file, cb) {
      heard[file].add(cb);
      return () => void heard[file].delete(cb);
    },
    follow,
    stop() {
      stopped = true;
      offWritten?.();
      for (const t of quiet.values()) clearTimeout(t);
      for (const w of watches.values()) w.close();
      watches.clear();
    },
  };
}
