// The glance as an open option (`OpenOptions.glance`): a file read beside the explorer is opened by the ordinary open path, so
// Markdown is drawn rendered and code highlighted, but reads at most `max` bytes through the explorer's read on rest, holds its
// store read-only and apart from the window's registry (so no other pane is ever handed a cut file), and says when it is cut.
// It marks nothing opened, remembers no place, watches nothing and keeps no history of its own.
import { notify, paneOf } from '../notices/index.ts';
import type { KitContext } from '../kits/context.ts';
import { basename } from '@marxy/core/src/index-model/paths.ts';
import { readOnlyStore } from './entries.ts';
import type { DocumentStore } from './store.ts';

/** The most a glance reads of a file: the shell's own cap for a read on rest. */
export const GLANCE_MAX = 2 * 1024 * 1024;

/** The words that mark a glance of a file cut at `GLANCE_MAX`. */
export const CUT_WORDS = 'first 2 MB';

/** What `OpenOptions.glance` asks for: the file read at most this far, and its size when the caller already knows it. */
export interface GlanceOpen {
  readonly max: number;
  readonly size?: number;
}

/** What a glance's store stands for: the file's real size (null when not known) and whether the store holds less than the file. */
export interface GlanceFacts {
  readonly size: number | null;
  readonly cut: boolean;
  readonly words: string;
}

/**
 * The glance's stores, the one owner of the question "is this the whole file?". A pane that shows a glance answers `path()`
 * with the file's own path while its store holds a cut, read-only copy, so anything that looks a file up by path asks here.
 */
const glances = new WeakMap<DocumentStore, GlanceFacts>();

/** What `store` is a glance of, or null when it is an ordinary document's store. */
export const glanceFactsOf = (store: DocumentStore | null | undefined): GlanceFacts | null => (store ? glances.get(store) ?? null : null);

/** Whether `store` is a glance's. */
export const isGlanceStore = (store: DocumentStore | null | undefined): boolean => glanceFactsOf(store) !== null;

/** The store a pane shows `path` through, never a glance's cut copy: the document as it is, or null when none is open whole. */
export function wholeStoreFor(panes: readonly { path(): string | null; content: { store(): DocumentStore | null } }[], path: string): DocumentStore | null {
  for (const p of panes) {
    if (p.path() !== path) continue;
    const store = p.content.store();
    if (store && !isGlanceStore(store)) return store;
  }
  return null;
}

/**
 * A line longer than this is drawn only this far: one unbroken line of megabytes (a minified file) cannot be laid out in a
 * frame, and a glance is a look, not a read.
 */
export const GLANCE_LINE_MAX = 64 * 1024;

/** The glanced bytes, whether the file goes on past them, and what the cut is called in the notice. */
export interface GlanceRead {
  readonly bytes: Uint8Array;
  readonly cut: boolean;
  readonly words: string;
  /** The file's size: the caller's, else a stat's; null when neither. */
  readonly size: number | null;
}

/** Where `bytes` end once a line past `GLANCE_LINE_MAX` is cut there, or their length when none is. */
function endAtLongLine(bytes: Uint8Array): number {
  let at = 0;
  // scale: one native indexOf a line, over the at most 2 MB the glance read
  while (at < bytes.length) {
    const nl = bytes.indexOf(10, at);
    if (nl === -1 || nl - at > GLANCE_LINE_MAX) return bytes.length - at > GLANCE_LINE_MAX ? at + GLANCE_LINE_MAX : bytes.length;
    at = nl + 1;
  }
  return bytes.length;
}

/** Reads `file` on rest, at most `max` bytes; cut when the file is longer than what came back (a full read of unknown length counts as cut). */
export async function readGlance(kit: KitContext, file: string, glance: GlanceOpen): Promise<GlanceRead> {
  const max = glance.max;
  const [size, bytes] = await Promise.all([glance.size !== undefined ? glance.size : kit.files.stat(file).then((s) => s?.size ?? null, () => null), kit.files.rest(file, max)]);
  const end = endAtLongLine(bytes);
  if (end < bytes.length) return { bytes: bytes.subarray(0, end), cut: true, words: 'the start of a very long line', size };
  return { bytes, cut: size !== null ? size > bytes.length : bytes.length >= max, words: CUT_WORDS, size };
}

/** The glance's store: the file's own, read-only, refusing every write and saying so in the pane. */
export function glanceStore(made: DocumentStore, doc: HTMLElement, facts: GlanceFacts): DocumentStore {
  const store = readOnlyStore(made, (text) => notify({ kind: 'refused', text, transient: true }, { pane: paneOf(doc) }), (path) => `${basename(path)} is only glanced at: Enter opens it for editing · nothing was written.`);
  glances.set(store, facts);
  return store;
}

/** A cut file says so in its pane, and that Enter reads it whole. */
export function sayCut(doc: HTMLElement, words: string): void {
  notify({ kind: 'info', text: `Glance: ${words === CUT_WORDS ? 'the ' : ''}${words} of this file, read-only · Enter opens it whole` }, { pane: paneOf(doc) });
}
