// One file, one spelling. Marxy files what it knows about a file under its path, and a path can be written in several ways:
// another case or another composition of an accent on a disk that takes them for one name. This is the one owner of "are
// these two the same file", and the disk answers it, never the letters: on Linux, and in some folders of any system,
// `Notes.md` and `notes.md` are two files.
//
// It is asked at the door. What the reader opens is spelled as the disk writes it before anything is read or looked up, so
// Recent, the pins, the notes, the kinds, the trust and the copies are only ever given one spelling of a file and compare paths
// letter for letter. What an earlier Marxy kept under another spelling joins it then, through `files/moved.ts`.
import { normalizePath, otherSpellings, respelled } from '@marxy/core/src/index-model/paths.ts';

export interface SpellingDeps {
  readonly shell: {
    /** Tells the shell the reader opened `path`; the path the system resolved it to, or nothing when it could not. */
    markOpened?(path: string): Promise<unknown>;
    realPath(path: string): Promise<string>;
  };
  /** Every path something is kept under (`Moved.known`). */
  known(): Iterable<string>;
  /** Takes what is kept under `from` to `to`, another spelling of the same file. */
  move(from: string, to: string): Promise<unknown>;
}

export interface Spelling {
  /**
   * The reader opens `path`: the shell is told, and the answer is `path` as the disk spells it, with what is kept under any
   * other spelling of it now kept under that one. A path that is not there, or that the disk will not name, is given back as it is.
   */
  opened(path: string): Promise<string>;
  /** What is kept under another spelling of `path`, a file already open under the disk's, joins it: for state read after the open. */
  join(path: string): Promise<void>;
}

export function createSpelling(deps: SpellingDeps): Spelling {
  const { shell } = deps;
  const realOf = (path: string): Promise<string | null> => shell.realPath(path).then(normalizePath, () => null);

  /** Joins the other spellings of `path`, whose real path is `real`; `asked` is known to be one of them. */
  async function gather(path: string, real: string, asked: string | null): Promise<void> {
    for (const other of new Set([...(asked === null || asked === path ? [] : [asked]), ...otherSpellings(path, deps.known())])) {
      if (other !== asked && (await realOf(other)) !== real) continue;
      // What could not follow stays under its old spelling, and the next open tries again: the file opens either way.
      await deps.move(other, path).catch((e: unknown) => console.warn(`marxy: what is kept under ${other} did not join ${path}: ${String(e)}`));
    }
  }

  return {
    async opened(path) {
      const answer = await shell.markOpened?.(path).catch(() => null);
      if (typeof answer !== 'string') return path;
      const real = normalizePath(answer);
      const found = respelled(path, real);
      let to = path;
      if (found.path !== normalizePath(path)) {
        // Past a link the last names may be the target's own: only a spelling the disk leads to the same file is taken.
        if (found.whole || (await realOf(found.path)) === real) to = found.path;
      }
      await gather(to, real, path);
      return to;
    },
    async join(path) {
      if (otherSpellings(path, deps.known()).length === 0) return;
      const real = await realOf(path);
      if (real !== null) await gather(path, real, null);
    },
  };
}
