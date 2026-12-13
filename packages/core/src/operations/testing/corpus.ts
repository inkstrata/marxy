// Test helpers shared by operation tests. Not imported by product code.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import type { Document, Source } from '../../contracts/ast.ts';
import { parseMarkdown } from '../../parse/parse.ts';

const corpusUrl = new URL('../../../../../fixtures/corpus/', import.meta.url);

export interface CorpusDocument {
  readonly file: string;
  readonly bytes: Uint8Array;
  readonly document: Document;
}

/** How thorough the long sweeps are: `MARXY_TEST_DEPTH=full` runs them over the whole corpus; any other value, or none, is quick. */
export const FULL_DEPTH = process.env.MARXY_TEST_DEPTH === 'full';
/** At quick depth a sweep leaves out corpus files bigger than this: the two big ones held most of the suite's time. */
export const SWEEP_MAX_BYTES = 64 * 1024;

/** Every Markdown file of the fixture corpus, parsed. */
export function corpusDocuments(): CorpusDocument[] {
  return readdirSync(corpusUrl)
    .filter((name) => name.endsWith('.md'))
    .sort()
    .map((file) => {
      const bytes = new Uint8Array(readFileSync(new URL(file, corpusUrl)));
      return { file, bytes, document: parseMarkdown(bytes, { file }) };
    });
}

/**
 * The corpus for a sweep that runs a whole-file check for every block, range or node of a file, which grows with the
 * square of the file: at quick depth the files of at most `SWEEP_MAX_BYTES`, at full depth every one. A test that
 * needs a named file, or reads each file once, takes `corpusDocuments()`.
 */
export function sweepDocuments(): CorpusDocument[] {
  const all = corpusDocuments();
  return FULL_DEPTH ? all : all.filter((d) => d.bytes.length <= SWEEP_MAX_BYTES);
}

/**
 * Minimal-diff assertion: `before` and `after` have equal length and differ only at bytes inside
 * `spans` (byte ranges of `before`, which must not overlap).
 */
export function assertOnlySpansChanged(before: Uint8Array, after: Uint8Array, spans: readonly Source[]): void {
  assert.equal(after.length, before.length, 'the edit must not change the length');
  for (let i = 0; i < before.length; i++) {
    if (before[i] === after[i]) continue;
    assert.ok(spans.some((s) => i >= s.start && i < s.end), `byte ${i} changed outside the allowed spans`);
  }
}
