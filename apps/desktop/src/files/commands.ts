// The verbs a file has wherever it is shown, as commands that take the file as their argument: Copy path, Copy link,
// Reveal, Open with the system and Show in columns. The file menu (menu.ts) makes its rows of them, and the Line lists
// the ones that make sense for the file in front (`fileCommands`). Each is asked of a file and the calls it may make
// (`FileEnv`), so it reaches nothing global and runs in a test as it runs in the app.
import { basename, dirname, relativePath } from '@marxy/core/src/index-model/paths.ts';
import type { ShellCan, ShellNeed } from '@marxy/shell-api';
import type { AppShell } from '../app-types.ts';
import type { AppContext, Command } from '../commands/registry.ts';
import { notHere } from '../commands/not-here.ts';
import type { OpenRun } from '../document/open-run.ts';
import type { NoticeKind } from '../notices/index.ts';

/** The system's file manager by its name, for Reveal's words. */
export type FileOs = 'mac' | 'windows' | 'linux';

/** What a file's verb is asked about: the file, and what it is. */
export interface FileTarget {
  readonly path: string;
  /** A folder: opened in columns, never read. */
  readonly folder?: boolean;
  /** An archive's entry held in memory (`archive-entry:`): no place on disk to hand over or show. */
  readonly entry?: boolean;
  /** Kept online and not on the disk: a verb that would read it would fetch it. */
  readonly online?: boolean;
}

/** The unsaved changes of a file no pane shows, and what can be done with them. */
export interface UnsavedActs {
  save(): void;
  read(): void;
  discard(): void;
}

/** What a file's verbs may ask and do. The app's is `fileEnvOf` (env.ts); a test gives its own. */
export interface FileEnv {
  readonly os: FileOs;
  /** The file the focused pane shows, when it is a file on disk; null for a page of the app's own, a scratch document or nothing. */
  front(): string | null;
  /** Whether the window has two panes: Open beside is then Show in the other pane. */
  twoPanes(): boolean;
  /** Whether the system can be handed a file, to open in its program or to show in its folder: two answers of the shell's record. */
  canHandOver(how: 'open' | 'reveal'): boolean;
  /** A scratch document or a page of the app's own: a tab, but no file. */
  scratch(path: string): boolean;
  /** A program, which Marxy never starts. */
  isProgram(path: string): boolean;
  isPinned(path: string): boolean;
  /** Whether `path` can be compared with `other` here. */
  canCompare(path: string, other: string): boolean;
  /** The entry's name inside its archive; null when it is not one held. */
  entryName(path: string): string | null;
  /** The unsaved changes of `path` that no pane shows, or null. */
  unsaved(path: string): UnsavedActs | null;
  /**
   * Opens `path` in the focused pane; `stay` opens it without moving the focus. Settles once the open has run its course, or
   * the reader is asked about unsaved changes. A caller that opens many gives each the same `run` and awaits it: the run is
   * `stopped` once the reader has asked for something else. `onCommitted` runs once the open goes ahead (`OpenOptions`).
   */
  open(path: string, o?: { readonly stay?: boolean; readonly run?: OpenRun; readonly onCommitted?: () => void }): void | Promise<void>;
  openBeside(path: string): void;
  readAs(path: string): void;
  metadata(path: string): void;
  exportFile(path: string): void;
  showInPlaces(path: string): void;
  showInColumns(path: string): void;
  /** A folder's columns. */
  openInColumns(dir: string): void;
  /** Search, scoped to a folder. */
  searchHere(dir: string): void;
  compare(path: string, other: string): void;
  togglePin(path: string): void;
  copy(text: string, said: string): void;
  handOver(path: string, how: 'open' | 'reveal'): void;
}

/** One of a file's verbs: its words, when it can run on a file, and what it does to it. */
export interface FileCommand {
  readonly id: string;
  title(file: FileTarget, env: FileEnv): string;
  when(file: FileTarget, env: FileEnv): boolean;
  run(file: FileTarget, env: FileEnv): void;
}

/** Reveal's row by the system: what its file manager is called. */
export function revealWords(os: FileOs): string {
  return os === 'mac' ? 'Reveal in Finder' : os === 'windows' ? 'Reveal in Explorer' : 'Reveal in Files';
}

/** The system a browser says it runs on. */
export function osOf(platform: string): FileOs {
  if (/mac|iphone|ipad/i.test(platform)) return 'mac';
  return /^win/i.test(platform) ? 'windows' : 'linux';
}

/**
 * A Markdown link to `to` from the document `from`: `[name](relative/path)`, the path from `from`'s folder. In the
 * address a `%`, a space, a bracket or an angle bracket is percent-encoded (`%` first, so `100%.md` stays that file); in
 * the name a square bracket or a backslash is escaped. So the link stays one link, to that file, where it is pasted.
 */
export function linkText(from: string, to: string): string {
  const rel = relativePath(dirname(from), to) || basename(to);
  const address = rel.replace(/[% ()<>[\]]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`);
  const name = basename(to).replace(/[[\]\\]/g, (c) => `\\${c}`);
  return `[${name}](${address})`;
}

/** A file on the disk: neither an archive's entry nor a scratch document or a page of the app's own. */
const onDisk = (file: FileTarget, env: FileEnv): boolean => !file.entry && !env.scratch(file.path);

export const FILE_COMMANDS = {
  copyPath: {
    id: 'file.copy-path',
    title: (file) => (file.entry ? 'Copy path in the archive' : 'Copy path'),
    when: (file, env) => file.entry === true || !env.scratch(file.path),
    run: (file, env) => env.copy(file.entry ? (env.entryName(file.path) ?? basename(file.path)) : file.path, 'Copied the path'),
  },
  copyLink: {
    id: 'file.copy-link',
    title: () => 'Copy link',
    // From the document in front to another file: a link to itself says nothing.
    when: (file, env) => {
      const front = env.front();
      return front !== null && front !== file.path && onDisk(file, env);
    },
    run: (file, env) => {
      const front = env.front();
      if (front !== null) env.copy(linkText(front, file.path), 'Copied a link');
    },
  },
  reveal: {
    id: 'file.reveal',
    title: (_file, env) => revealWords(env.os),
    when: (file, env) => env.canHandOver('reveal') && onDisk(file, env),
    run: (file, env) => env.handOver(file.path, 'reveal'),
  },
  openInSystem: {
    id: 'file.open-in-system',
    title: () => 'Open with the system',
    // A program is never started from Marxy, and a file kept online would be fetched.
    when: (file, env) => env.canHandOver('open') && onDisk(file, env) && !file.online && !env.isProgram(file.path),
    run: (file, env) => env.handOver(file.path, 'open'),
  },
  showInColumns: {
    id: 'file.show-in-columns',
    title: () => 'Show in columns',
    when: (file, env) => !file.folder && onDisk(file, env),
    run: (file, env) => env.showInColumns(file.path),
  },
} as const satisfies Readonly<Record<string, FileCommand>>;

/** What a notice the hand-over says needs: the words, and the kind of news. */
export type Say = (text: string, kind: NoticeKind) => void;

/** What handing a file over asks of a shell's record. */
interface Hands {
  readonly can: Pick<ShellCan, 'openFiles' | 'reveal'>;
}

/** Whether `shell` can hand a file over: `open` and `reveal` are answers of their own, and Reveal may stay where Open is refused. */
export const canHandOver = (shell: Hands, how: 'open' | 'reveal'): boolean => (how === 'open' ? shell.can.openFiles : shell.can.reveal);

/**
 * Hands `path` to the system: opened in the program it gives the file, or shown selected in its folder. Says plainly
 * when this shell cannot (what offered it was drawn while it could), never starts a program, and says why when the system refused. The one way every surface
 * does it (the file card, the glance, the file menu).
 */
export async function handOver(shell: Hands & Pick<AppShell, 'openInSystem' | 'markOpened'>, path: string, how: 'open' | 'reveal', say: Say, o: { readonly program?: boolean; readonly asked?: boolean } = {}): Promise<void> {
  if (!canHandOver(shell, how)) {
    say(how === 'open' ? notHere('openFiles', `${basename(path)} was not opened`) : notHere('reveal', `${basename(path)} was not shown`), 'refused');
    return;
  }
  if (how === 'open' && o.program) return;
  try {
    // The reader's press is the asking: the file is theirs to hand over now.
    if (o.asked) await shell.markOpened(path);
    await shell.openInSystem(path, how);
  } catch (e) {
    say(`${basename(path)} could not be ${how === 'open' ? 'opened' : 'shown in its folder'}: ${e instanceof Error ? e.message : String(e)}`, 'error');
  }
}

/**
 * The file verbs as the Line lists them, on the file in front: each is the file command, given the focused pane's file
 * and the app's calls (`env`, read when it runs). Show in columns is `view.show-in-columns`, already the Line's.
 */
export function fileCommands(env: (ctx: AppContext) => FileEnv | null): readonly Command[] {
  const on = (cmd: FileCommand, title: string, needs?: readonly ShellNeed[]): Command => {
    const target = (ctx: AppContext): { file: FileTarget; env: FileEnv } | null => {
      const e = env(ctx);
      const path = e?.front() ?? null;
      return e && path !== null ? { file: { path }, env: e } : null;
    };
    return {
      id: cmd.id,
      title,
      group: 'document',
      ...(needs ? { needs } : {}),
      when: (ctx) => {
        const t = target(ctx);
        return t !== null && cmd.when(t.file, t.env);
      },
      run: async (ctx) => {
        ctx.closePalette();
        const t = target(ctx);
        if (t && cmd.when(t.file, t.env)) cmd.run(t.file, t.env);
      },
    };
  };
  return [
    on(FILE_COMMANDS.copyPath, "Copy the file's path"),
    on(FILE_COMMANDS.reveal, 'Reveal the file in its folder', ['reveal']),
    on(FILE_COMMANDS.openInSystem, 'Open the file with the system', ['openFiles']),
  ];
}
