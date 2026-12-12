// The transform library's registry: one list of `{ id, name, group, fn }` that the
// palette, the toolbar and the verb menu read, so they agree. `ids.json` is the catalogue (50 ids
// in all); every id is either implemented here or listed in
// `NOT_YET` with its reason, and a test holds that line.
//
// Each `fn` is pure `string -> string`. It keeps the file's line endings and byte-order mark (see `wrap`):
// that is the fidelity property, and `registry.test.ts` applies it to every entry.
import catalogue from './ids.json' with { type: 'json' };
import { CASE } from './case.ts';
import { CLEAN } from './clean.ts';
import { CONVERT } from './convert.ts';
import { EXTRACT } from './extract.ts';
import { LINES } from './lines.ts';
import { withParse, withSurround } from './prose.ts';
import type { TransformContext, TransformDef, TransformKind } from './types.ts';

export type { ParsedText, TransformContext, TransformKind } from './types.ts';

export type TransformGroup = 'Clean' | 'Convert' | 'Lines' | 'Case' | 'Extract';

export interface CatalogueEntry {
  readonly id: string;
  readonly name: string;
  readonly group: TransformGroup;
}

export interface Transform extends CatalogueEntry {
  readonly kind: TransformKind;
  readonly outsideCode: boolean;
  readonly idempotent: boolean;
  readonly fn: (text: string, ctx?: TransformContext) => string;
}

/** The catalogue: every id the transform table names, in its order. */
export const CATALOGUE: readonly CatalogueEntry[] = catalogue as readonly CatalogueEntry[];

/** Catalogue ids not built yet, each with why. Empty now; a new catalogue id may be listed here until it is built. One per line, sorted by id. */
export const NOT_YET: Readonly<Record<string, string>> = {};

const eolOf = (s: string): string => /\r\n|\n|\r/.exec(s)?.[0] ?? '\n';
const BOM = '﻿';

/**
 * The fidelity wrapper. An `edit` or `derive` body sees LF text; the result is written back with the line ending the
 * input used (its first, when it mixes them; never a kind the input lacks), and a body that returns its input
 * unchanged returns the original bytes, mixed endings and all. An `edit` keeps a leading BOM; a `derive` output has none.
 */
function wrap(def: TransformDef): Transform['fn'] {
  return (text, ctx = {}) => {
    if (def.kind === 'literal') return def.run(text, ctx);
    const bom = text.startsWith(BOM);
    const body = bom ? text.slice(1) : text;
    const keepBom = (s: string): string => (bom && def.kind === 'edit' ? BOM + s : s);
    if (def.raw) {
      const out = withParse(body, ctx.parsed, () => def.run(body, ctx));
      return out === body ? text : keepBom(out);
    }
    const endings = body.match(/\r\n|\r|\n/g) ?? [];
    const eol = endings[0] ?? '\n';
    const lf = body.replace(/\r\n|\r/g, '\n');
    const toLf = (s: string): string => s.replace(/\r\n|\r/g, '\n');
    // Only a transform that promises to leave code alone reads the document around the selection.
    const out =
      ctx.surround && def.outsideCode
        ? withSurround(lf, toLf(ctx.surround.before), toLf(ctx.surround.after), ctx.parsed, ({ inside, head, tail }) => {
            if (inside) return lf;
            if (head === 0 && tail === 0) return withParse(lf, ctx.parsed, () => def.run(lf, ctx));
            // The selection starts or ends inside a fence: that end is set aside and the rest is run alone, so the
            // fenced lines are never read as a paragraph.
            const core = lf.slice(head, lf.length - tail);
            return lf.slice(0, head) + (core === '' ? '' : def.run(core, ctx)) + lf.slice(lf.length - tail);
          })
        : withParse(lf, ctx.parsed, () => def.run(lf, ctx));
    if (out === lf) return text;
    let restored: string;
    if (new Set(endings).size > 1 && out.split('\n').length - 1 === endings.length) {
      // A mixed file whose line count did not change: line i keeps line i's own ending.
      let i = 0;
      restored = out.replace(/\n/g, () => endings[i++]!);
    } else {
      restored = eol === '\n' ? out : out.replace(/\n/g, eol);
    }
    return keepBom(restored);
  };
}

const DEFINITIONS: readonly TransformDef[] = [...CLEAN, ...CONVERT, ...LINES, ...CASE, ...EXTRACT];

const byId = new Map(DEFINITIONS.map((d) => [d.id, d]));

/** Every implemented transform, in catalogue order. */
export const TRANSFORMS: readonly Transform[] = CATALOGUE.flatMap((entry) => {
  const def = byId.get(entry.id);
  return def
    ? [{ ...entry, kind: def.kind, outsideCode: def.outsideCode === true, idempotent: def.idempotent === true, fn: wrap(def) }]
    : [];
});

export function transformById(id: string): Transform | undefined {
  return TRANSFORMS.find((t) => t.id === id);
}

/** Run one transform by id. An unknown or not-yet id returns the text unchanged (a pipeline step that cannot run keeps its input). */
export function runTransform(id: string, text: string, ctx?: TransformContext): string {
  return transformById(id)?.fn(text, ctx) ?? text;
}

/** Definitions the registry was built from, for the tests that hold the registry to the catalogue. */
export const DEFINITION_IDS: readonly string[] = DEFINITIONS.map((d) => d.id);
