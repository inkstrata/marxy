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

/** What `OpenOptions.glance` asks for: the file read at most this far. */
export interface GlanceOpen {
  readonly max: number;
}

/** The glanced bytes and whether the file goes on past them. */
export interface GlanceRead {
  readonly bytes: Uint8Array;
  readonly cut: boolean;
}

/** Reads `file` on rest, at most `max` bytes; cut when the file is longer than what came back (a full read of unknown length counts as cut). */
export async function readGlance(kit: KitContext, file: string, max: number): Promise<GlanceRead> {
  const [stat, bytes] = await Promise.all([kit.files.stat(file).catch(() => null), kit.files.rest(file, max)]);
  return { bytes, cut: stat ? stat.size > bytes.length : bytes.length >= max };
}

/** The glance's store: the file's own, read-only, refusing every write and saying so in the pane. */
export function glanceStore(made: DocumentStore, doc: HTMLElement): DocumentStore {
  return readOnlyStore(made, (text) => notify({ kind: 'refused', text, transient: true }, { pane: paneOf(doc) }), (path) => `${basename(path)} is only glanced at: Enter opens it for editing · nothing was written.`);
}

/** A cut file says so in its pane, and that Enter reads it whole. */
export function sayCut(doc: HTMLElement): void {
  notify({ kind: 'info', text: `Glance: the ${CUT_WORDS} of this file, read-only · Enter opens it whole` }, { pane: paneOf(doc) });
}
