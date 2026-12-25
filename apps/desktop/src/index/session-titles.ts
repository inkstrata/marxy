// The titles agent sessions give themselves, as the index learns them. A title is near the end of its file, so a session
// is read once per version, its last 64 KB, and only when a row that names it is on screen: a folder of thousands costs
// nothing until it is looked at, and a walk never reads one. The service (./service.ts) keeps what is learned with the
// file's entry, so the next launch has it without a read.
import type { IndexEntry } from '@marxy/core';
import { SESSION_TITLE_BYTES, sessionTitleIn, sessionTitleOf } from '@marxy/core';
import { pageText, textOfHead } from '../document/encoding.ts';
import { whenIdle } from '../startup/idle-work.ts';

/** Which version of a file a title was read from. */
export interface FileVersion {
  readonly mtimeMs: number;
  readonly size: number;
}

/** What was read from one version of a session: its title, empty when it says none (or could not be read). */
interface Read extends FileVersion {
  readonly title: string;
}

export interface SessionTitles {
  /** The title last read from `path`, whichever version it was; undefined when none was. */
  of(path: string): string | undefined;
  /** Whether a row has shown `path` in this run, so a change to it is read as it comes. */
  shown(path: string): boolean;
  /** A row showing `path` is on screen: its title is read, at idle, unless it was asked of this version before. */
  ask(path: string, version: FileVersion): void;
  /** A row showing `entry` is on screen, and it carries its title already. */
  learn(entry: IndexEntry): void;
  /** Holds the title `entry` had, as an older index said it, until the file is read again. */
  remember(entry: IndexEntry): void;
  /** Reads `path` now, for a caller already reading what changed in it. */
  read(path: string, version: FileVersion): Promise<void>;
  /** `entry` with the title read from its version, if one was. */
  titled(entry: IndexEntry): IndexEntry;
  /** The reads under way or queued; undefined when there are none. */
  pending(): Promise<void> | undefined;
}

/** Sessions read at once: a screen of them comes in two or three draws, and holds 1 MB while it does. */
const READS_AT_ONCE = 16;

const same = (a: FileVersion | undefined, b: FileVersion): boolean => a !== undefined && a.mtimeMs === b.mtimeMs && a.size === b.size;

/** `landed` is told the paths just read and whether any of them goes by another title than before. */
export function createSessionTitles(shell: { readTail?(path: string, maxBytes: number): Promise<Uint8Array> }, landed: (paths: ReadonlySet<string>, renamed: boolean) => void): SessionTitles {
  const known = new Map<string, Read>();
  /** The version last asked for, read or not: a row drawn again asks for nothing. */
  const asked = new Map<string, FileVersion>();
  const due = new Map<string, FileVersion>();
  let work: Promise<void> | undefined;

  const read = async (path: string, version: FileVersion): Promise<void> => {
    asked.set(path, version);
    // A title is written again as a session grows, so an end that says none has not taken it back: it was said further up.
    let title = known.get(path)?.title ?? '';
    try {
      const tail = await shell.readTail?.(path, SESSION_TITLE_BYTES);
      if (tail) {
        const whole = tail.length < SESSION_TITLE_BYTES;
        // The first line read of a longer file began before it.
        const lines = whole ? tail : tail.subarray(tail.indexOf(0x0a) + 1 || tail.length);
        title = sessionTitleIn(pageText(textOfHead(path, lines, true))) ?? (whole ? '' : title);
      }
    } catch {
      // Gone, out of reach or kept online: it goes by what it was called.
    }
    // A newer version was asked for meanwhile: its own read says the title.
    if (same(asked.get(path), version)) known.set(path, { mtimeMs: version.mtimeMs, size: version.size, title });
  };

  const drain = async (): Promise<void> => {
    while (due.size > 0) {
      const batch: [string, FileVersion][] = [];
      for (const one of due) {
        batch.push(one);
        due.delete(one[0]);
        if (batch.length === READS_AT_ONCE) break;
      }
      const before = batch.map(([path]) => known.get(path)?.title ?? '');
      await Promise.all(batch.map(([path, version]) => read(path, version)));
      landed(new Set(batch.map(([path]) => path)), batch.some(([path], i) => (known.get(path)?.title ?? '') !== before[i]));
    }
  };

  return {
    of: (path) => known.get(path)?.title || undefined,
    shown: (path) => asked.has(path),
    ask(path, version) {
      if (same(asked.get(path), version)) return;
      asked.set(path, version);
      due.set(path, version);
      work ??= whenIdle(drain).finally(() => {
        work = undefined;
      });
    },
    learn(entry) {
      const title = sessionTitleOf(entry);
      if (title === undefined) return;
      asked.set(entry.path, entry);
      known.set(entry.path, { mtimeMs: entry.mtimeMs, size: entry.size, title });
    },
    remember(entry) {
      const title = sessionTitleOf(entry);
      if (title !== undefined && !known.has(entry.path)) known.set(entry.path, { mtimeMs: entry.mtimeMs, size: entry.size, title });
    },
    read,
    titled(entry) {
      const found = known.get(entry.path);
      return found && found.title !== '' && found.title !== entry.title && same(found, entry) ? { ...entry, title: found.title } : entry;
    },
    pending: () => work,
  };
}
