// What an agent's session says about itself, for Metadata: its models, when it began, when it last wrote, its tokens.
// Read shows the session through a view that has counted them on the way, so they are asked of that view. A session that
// opened in Source has none: its bytes are read once, in slices that give the loop back, and kept while they are the file's.
import { createTranscriptDeriver } from '@marxy/core/src/derive/jsonl-transcript.ts';
import type { SessionFacts } from '@marxy/core/src/derive/session-facts.ts';
import { labelInvisibles } from '@marxy/core/src/derive/transcript-html.ts';
import { modifiedWords } from '../frame/model/metadata.ts';
import { transcriptIn } from '../kinds/transcript-view.ts';
import { yieldToMain } from '../scheduler/index.ts';

export interface SessionNow {
  readonly facts: SessionFacts;
  /** False while the file is still being read: the facts are of the lines read so far. */
  readonly done: boolean;
}

/** Bytes a slice reads before the loop is given back. */
const SLICE_BYTES = 256 * 1024;

/** The facts of bytes no view has read, or null while they are being read. */
const read = new WeakMap<Uint8Array, SessionFacts | null>();
/** The bytes whose end a view was asked to say, so a redraw before then does not ask again. */
const awaited = new WeakSet<Uint8Array>();

async function readFacts(bytes: Uint8Array, bytesNow: () => Uint8Array | null): Promise<boolean> {
  const deriver = createTranscriptDeriver(bytes, '');
  while (!deriver.step(SLICE_BYTES)) {
    await yieldToMain('background');
    if (bytesNow() !== bytes) return false;
  }
  read.set(bytes, deriver.facts());
  return true;
}

/** The session's facts as far as they are known; `ready` is called when they are whole. Null when nothing is read yet. */
export function sessionNow(article: HTMLElement, bytes: Uint8Array, bytesNow: () => Uint8Array | null, ready: () => void): SessionNow | null {
  const view = transcriptIn(article);
  if (view?.bytes === bytes) {
    const { done } = view;
    if (!done && !awaited.has(bytes)) {
      awaited.add(bytes);
      void view.settled().then(ready);
    }
    return { facts: view.facts(), done };
  }
  const known = read.get(bytes);
  if (known) return { facts: known, done: true };
  if (known === undefined) {
    read.set(bytes, null);
    void readFacts(bytes, bytesNow).then((whole) => (whole ? ready() : read.delete(bytes)));
  }
  return null;
}

const nf = (n: number): string => n.toLocaleString('en-GB');
/** Models named on the row before the rest are counted; the tooltip has them all. */
const MODELS_SHOWN = 3;

/** The rows of a session's facts, `[label, value, tooltip]`: one for each thing it says, none for what it does not. */
export function sessionRows(facts: SessionFacts): [string, string, string][] {
  const rows: [string, string, string][] = [];
  const { began, latest, tokens, messages } = facts;
  // A name is the file's word: what it hides is said, and one too long to be a name is cut.
  const models = facts.models.slice(0, 50).map((m) => labelInvisibles(m.length > 80 ? `${m.slice(0, 79)}…` : m));
  if (models.length > 0) {
    const more = facts.models.length - MODELS_SHOWN;
    rows.push([models.length === 1 ? 'Model' : 'Models', `${models.slice(0, MODELS_SHOWN).join(', ')}${more > 0 ? ` and ${nf(more)} more` : ''}`, models.join('\n')]);
  }
  if (began !== null) rows.push(['Began', modifiedWords(began), 'The earliest time a line gives']);
  if (latest !== null && latest !== began) rows.push(['Last line', modifiedWords(latest), 'The latest time a line gives']);
  if (tokens !== null) {
    const counted = `Counted once for each of its ${nf(messages)} ${messages === 1 ? 'message' : 'messages'}`;
    rows.push(['Tokens in', nf(tokens.read), `What the model was sent. ${counted}`]);
    if (tokens.cached > 0) rows.push(['From cache', nf(tokens.cached), 'How many of the tokens in came from the model’s cache']);
    rows.push(['Tokens out', nf(tokens.written), `What the model wrote. ${counted}`]);
  }
  return rows;
}
