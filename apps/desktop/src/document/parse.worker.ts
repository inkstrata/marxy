// The Markdown parse of a large document, off the main thread. It is core's own `parseMarkdown`, the one parser, run on
// the bytes the page sent; the result goes back as core's handoff pieces (the head, the top-level blocks a batch at a
// time, the notes), so the page receives it in short tasks and puts back the same document (`parse-worker.ts`). Nothing
// is rendered or sanitised here. A file with a definition parses whole, as it must, but the whole is this thread's.
// Asked for a first part (`first`, a size in bytes), it answers with that before the whole: the page's first screens are
// drawn while the rest is parsed.
// The parse's own modules, not core's index: the worker loads only what the parse needs (as the highlight worker does).
import { parseFirstPart } from '@marxy/core/src/parse/first-part.ts';
import { parseMarkdown } from '@marxy/core/src/parse/parse.ts';
import { handoffPieces } from '@marxy/core/src/parse/handoff.ts';

interface Job {
  readonly id: number;
  readonly bytes: Uint8Array;
  readonly file: string;
  readonly first?: number;
}

const scope = self as unknown as { onmessage: ((e: MessageEvent<Job>) => void) | null; postMessage(m: unknown): void };

scope.onmessage = (event) => {
  const { id, bytes, file, first } = event.data;
  try {
    if (first !== undefined) {
      const part = parseFirstPart(bytes, { file, size: first });
      if (part === null) scope.postMessage({ id, first: null });
      // One message: a part is about the size of one of the whole's pieces.
      else scope.postMessage({ id, first: [...handoffPieces(part, bytes.length)] });
    }
    for (const piece of handoffPieces(parseMarkdown(bytes, { file }))) scope.postMessage({ id, piece });
  } catch (error) {
    scope.postMessage({ id, failed: String(error) });
  }
};
