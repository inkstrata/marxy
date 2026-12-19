// What a name alone suggests when the registry has no row for it: a guess from a hand-checked table of extensions, never a
// reading. The table (`guess-table.ts`) is imported when a card asks, so it costs nothing at start. The bytes outrank the
// name: a caller asks only for a file whose head named no kind, and a name never chooses how a file is read.
import { extensionOf } from '../index-model/paths.ts';
import { aNoun } from './words.ts';
import { nameTypeOf } from './registry.ts';

export interface NameGuess {
  /** What the kind is called, lower case unless it is a name, no article: "Sketch design file". */
  readonly kind: string;
  readonly family: 'design' | 'image' | '3d' | 'cad' | 'disk' | 'package' | 'system' | 'download' | 'archive' | 'document' | 'email' | 'security' | 'data' | 'science' | 'audio' | 'video' | 'font' | 'game';
  /** The program that usually opens it. */
  readonly app: string;
  /** A format specification or the vendor's own page, as a bare URL. */
  readonly source: string;
  readonly confidence: 'high' | 'medium' | 'low';
}

/** The guesses for one extension: one, or every format that shares it. */
export interface NameGuesses {
  readonly ext: string;
  readonly candidates: readonly NameGuess[];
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
  return byExt;
}

/** The guesses the name of `path` allows, or null: a name the registry has a row for, or one the table does not hold. */
export async function nameGuessOf(path: string): Promise<NameGuesses | null> {
  const ext = extensionOf(path);
  if (!ext || nameTypeOf(path)) return null;
  const candidates = (await guessTable()).get(ext);
  return candidates ? { ext, candidates } : null;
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
