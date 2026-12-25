// The title an agent's session gives itself. A tool writes it as a line of its own and writes it again as the session
// grows, so it is near the end of the file: it is read from the last 64 KB alone, never from the whole session.
//
// Three lines say one: `custom-title` (what the reader named it), `ai-title` (what the tool named it) and `summary`. The
// reader's own comes first however old it is, then the newest of the others. Each carries the id its tool writes with it,
// and a line without one is some other file's data, not a session's title.
import { basename } from './paths.ts';

/** Whether `path` names a file that can hold a session (a `.jsonl`); it is read as one when its kind is `transcript` too. */
export const derivesTranscript = (path: string | null | undefined): boolean => path != null && /\.jsonl$/i.test(path);

/** How much of a session's end is read for its title. */
export const SESSION_TITLE_BYTES = 64 * 1024;
/** Characters of a title that are shown; a longer one ends in an ellipsis. */
const TITLE_MAX = 200;

/** What one line says of the title: whether the reader gave it, and its words (empty when it was taken back). */
interface Said {
  readonly custom: boolean;
  readonly title: string;
}

const decoder = new TextDecoder('utf-8');
const NAMES_A_TITLE = /"(?:custom-title|ai-title|summary)"/;

/** `raw` on one line: control characters and runs of space are one space, and what is past `TITLE_MAX` is cut. */
function oneLine(raw: string): string {
  // The bytes read are at most `SESSION_TITLE_BYTES`, and so is any string in them.
  const words = raw.replace(/[\p{Cc}\s]+/gu, ' ').trim();
  const chars = Array.from(words);
  return chars.length > TITLE_MAX ? `${chars.slice(0, TITLE_MAX - 1).join('').trimEnd()}…` : words;
}

function saidBy(line: string): Said | null {
  if (!NAMES_A_TITLE.test(line)) return null;
  let value: unknown;
  try {
    value = JSON.parse(line);
  } catch {
    return null;
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const { type, customTitle, aiTitle, summary, sessionId, leafUuid } = value as Record<string, unknown>;
  if (type === 'custom-title' && typeof customTitle === 'string' && typeof sessionId === 'string') return { custom: true, title: oneLine(customTitle) };
  if (type === 'ai-title' && typeof aiTitle === 'string' && typeof sessionId === 'string') return { custom: false, title: oneLine(aiTitle) };
  if (type === 'summary' && typeof summary === 'string' && typeof leafUuid === 'string') return { custom: false, title: oneLine(summary) };
  return null;
}

/**
 * The title said in `tail`, the last bytes of a session: empty when the reader took theirs back and there is no other, and
 * null when nothing there speaks of one. `whole` is whether `tail` is the
 * whole file: when it is not, its first line began before it and is passed over. A last line still being written is no
 * JSON yet, and is passed over too.
 */
export function sessionTitleIn(tail: Uint8Array, whole: boolean): string | null {
  const text = decoder.decode(tail);
  const from = whole ? 0 : text.indexOf('\n') + 1;
  if (!whole && from === 0) return null;
  let given: string | null = null;
  let takenBack = false;
  let end = text.length;
  // scale: the lines of `tail`, which is at most SESSION_TITLE_BYTES long, from the last to the first
  while (end > from) {
    const start = Math.max(from, text.lastIndexOf('\n', end - 1) + 1);
    const said = saidBy(text.slice(start, end));
    // The newest line of the reader's own decides, also when it takes the name back.
    if (said?.custom && !takenBack) {
      if (said.title !== '') return said.title;
      takenBack = true;
    } else if (said && !said.custom && given === null && said.title !== '') given = said.title;
    end = start - 1;
  }
  return given ?? (takenBack ? '' : null);
}

/** The title an index entry has from its session, or undefined when it goes by its file's name. */
export const sessionTitleOf = (entry: { readonly path: string; readonly title: string }): string | undefined =>
  derivesTranscript(entry.path) && entry.title !== basename(entry.path) ? entry.title : undefined;
