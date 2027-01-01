// A scratch document has no file: text the app was handed (the clipboard, a diff) that renders and
// behaves like a document and writes nothing until the reader chooses Save As. Its path is not a
// path on disk, only a name that keeps two scratch documents apart: `untitled`, `untitled:2`,
// `untitled:3`... Nothing may treat it as a location: it has no folder, no neighbours and nothing to watch.
// One that is the reader's version of a file (displaced.ts) ends in that file's name, `untitled:4/main.py`: it is read as what
// that name says, is called after it, and Save offers it. Any other is Markdown until Save As names it.
import { basename } from '@marxy/core/src/index-model/paths.ts';
import { appPageLabel } from './page-address.ts';

/** The one shape of a scratch path: `untitled`, then `untitled:2` and up, or with the name of the file it is a version of. Strict, so a real file never matches: one name after the slash, which may hold a backslash where a file's may. */
const SHAPE = /^untitled(?::(?:[2-9]|[1-9]\d+)|:[1-9]\d*\/([^/]+))?$/;

export function isUntitled(path: string | null | undefined): boolean {
  return typeof path === 'string' && SHAPE.test(path);
}

/** The name of the file a scratch document is the reader's version of; null for any other, and for a path that is a file's. */
export const versionOf = (path: string): string | null => SHAPE.exec(path)?.[1] ?? null;

/** What a version of the file called `name` is called. */
export const versionLabel = (name: string): string => `Your version of ${name}`;

/** The path whose name says how `path` is read: its own, or a Markdown file's for a document with no file that is no version of one. */
export const readAsPath = (path: string): string => (isUntitled(path) && versionOf(path) === null ? 'untitled.md' : path);

/**
 * Hands out scratch paths in order, never one twice: a scratch document closed and another opened must not
 * share an undo history, a position record or a stale selection. One namer per app instance (a closure, not
 * module state).
 */
export interface UntitledNamer {
  /** `file`: the name of the file it is a version of. */
  next(file?: string): string;
}

export function createUntitledNamer(): UntitledNamer {
  let issued = 0;
  return {
    next(file) {
      issued += 1;
      if (file) return `untitled:${issued}/${file}`;
      return issued === 1 ? 'untitled' : `untitled:${issued}`;
    },
  };
}

/** What the reader is told a document is called: "Untitled" (and "Untitled 2"), "Your version of B.md", else the file's own name. */
export function documentName(path: string): string {
  if (!isUntitled(path)) return appPageLabel(path) ?? basename(path);
  const file = versionOf(path);
  if (file !== null) return versionLabel(file);
  const n = path.split(':')[1];
  return n === undefined ? 'Untitled' : `Untitled ${n}`;
}

/** The notice said wherever a feature needs a folder the document does not have. */
export const NO_FOLDER_YET = 'This document is not saved yet, so it has no folder · nothing was changed · Save it first.';
