// What a name alone suggests when the registry has no row for it: a guess from a hand-checked table of extensions, never a
// reading. The table (`guess-table.ts`) is imported when a card asks, so it costs nothing at start. The bytes outrank the
// name: a caller asks only for a file whose head named no kind, and a name never chooses how a file is read.
import { extensionOf } from '../index-model/paths.ts';
import { aNoun } from './words.ts';
import { isSecretName, nameTypeOf } from './registry.ts';
import { magicOf, type Magic } from '../viewer/bytes.ts';

/** What the first bytes are, as far as a name's format cares: a container it may live in, or nothing Marxy recognises. */
export type Container = 'none' | 'zip' | 'ole' | 'sqlite' | 'gzip' | '7z' | 'other';

export interface NameGuess {
  /** What the kind is called, lower case unless it is a name, no article: "Sketch design file". */
  readonly kind: string;
  readonly family: 'design' | 'image' | '3d' | 'cad' | 'disk' | 'package' | 'system' | 'download' | 'archive' | 'document' | 'email' | 'security' | 'data' | 'science' | 'audio' | 'video' | 'font' | 'game';
  /** The program that usually opens it. */
  readonly app: string;
  /** A format specification or the vendor's own page, as a bare URL. */
  readonly source: string;
  readonly confidence: 'high' | 'medium' | 'low';
  /** The containers the file's bytes are when the name is right: the name decides only for a head of one of these. */
  readonly containers: readonly Container[];
}

/** The guesses for one extension: one, or every format that shares it. */
export interface NameGuesses {
  readonly ext: string;
  readonly candidates: readonly NameGuess[];
}

const OLE_SIGNATURE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];

/** The container the head is: `none` when no signature matches, `other` for a signature that is no container of the table's. */
export function containerOf(head: Uint8Array, magic: Magic | null = magicOf(head)): Container {
  if (OLE_SIGNATURE.every((b, i) => head[i] === b)) return 'ole';
  if (!magic || magic.len === 0) return 'none';
  switch (magic.format) {
    case 'a zip archive': return 'zip';
    case 'an SQLite database': return 'sqlite';
    case 'gzip': return 'gzip';
    case 'a 7z archive': return '7z';
    default: return 'other';
  }
}

/** The result of judging a name against the head: the guesses its bytes allow, or that the table knows the name and the bytes say otherwise. */
export interface NameJudged {
  readonly guess: NameGuesses | null;
  /** The table holds the name, but the bytes are a kind none of its formats are. */
  readonly clash: boolean;
}

let byExt: Promise<ReadonlyMap<string, readonly NameGuess[]>> | null = null;

/** The table by extension, loaded on first use. */
export function guessTable(): Promise<ReadonlyMap<string, readonly NameGuess[]>> {
  byExt ??= import('./guess-table.ts').then(({ NAME_GUESSES }) => {
    const map = new Map<string, NameGuess[]>();
    for (const { ext, ...guess } of NAME_GUESSES) {
      const list = map.get(ext);
      if (list) list.push(guess);
      else map.set(ext, [guess]);
    }
    return map;
  });
  // A failed load is tried again next time, not kept.
  byExt.catch(() => { byExt = null; });
  return byExt;
}

/** Every guess the name of `path` allows, or null: a name the registry has a row for, one the table does not hold, or a failed load. */
export async function nameGuessOf(path: string): Promise<NameGuesses | null> {
  const ext = extensionOf(path);
  if (!ext || nameTypeOf(path)) return null;
  const table = await guessTable().catch(() => null);
  let candidates = table?.get(ext);
  // A name that holds credentials is read as one first, whatever else its extension may also mean.
  if (candidates && isSecretName(path)) candidates = candidates.filter((c) => c.family === 'security');
  return candidates && candidates.length > 0 ? { ext, candidates } : null;
}

/** The name against the head: the candidates whose container the bytes are. The bytes outrank the name, so another container is a clash. */
export async function judgeName(path: string, head: Uint8Array): Promise<NameJudged> {
  const all = await nameGuessOf(path);
  if (!all) return { guess: null, clash: false };
  const here = containerOf(head);
  const candidates = all.candidates.filter((c) => c.containers.includes(here));
  if (candidates.length > 0) return { guess: { ext: all.ext, candidates }, clash: false };
  return { guess: null, clash: here !== 'none' };
}

/** The card's lead line for a guess: "Probably a Sketch design file", "Possibly a game save", "One of several kinds". */
export function guessVerdict(g: NameGuesses): string {
  if (g.candidates.length > 1) return 'One of several kinds';
  const c = g.candidates[0]!;
  return `${c.confidence === 'low' ? 'Possibly' : 'Probably'} ${aNoun({ noun: c.kind, title: c.kind, verdict: c.kind, bare: false })}`;
}

/** The reasons behind Why?: the program that opens a lone guess, or every kind a shared name may be. */
export function guessLines(g: NameGuesses): string[] {
  if (g.candidates.length === 1) {
    const c = g.candidates[0]!;
    return [`The name ends in .${g.ext}, which usually means ${aNoun({ noun: c.kind, title: c.kind, verdict: c.kind, bare: false })}, opened with ${c.app}.`];
  }
  return [
    `The name ends in .${g.ext}, which more than one format uses. It is one of:`,
    ...g.candidates.map((c) => `${c.kind} (${c.app})`),
  ];
}
