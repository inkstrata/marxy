// What a session says about itself: the models it names, its first and last time, and the tokens it used. Kept beside the
// transcript's tree and never in it: the page is for reading the conversation, and Metadata shows these when asked.
//
// A tool writes one message as several lines, each with that message's whole usage, so usage is kept by the message's id
// and counted once. A line written while the message was still coming may say less than a later one: the most said wins.

/** The tokens one message says it used. `read` counts everything sent to the model, `cached` the part of it from its cache. */
export interface TokenUse {
  readonly read: number;
  readonly cached: number;
  readonly written: number;
}

export interface SessionFacts {
  /** The models named, in the order they first appear. */
  readonly models: readonly string[];
  /** The earliest and the latest time a line gives, in milliseconds; null when none does. */
  readonly began: number | null;
  readonly latest: number | null;
  /** The sum over messages, null when no message says; `messages` is how many said. */
  readonly tokens: TokenUse | null;
  readonly messages: number;
}

/** What one line says, already read from its bytes. */
export interface LineFacts {
  readonly time?: string;
  readonly model?: string;
  /** The message's id, which every line of one message repeats. */
  readonly message?: string;
  readonly use?: TokenUse;
}

export interface SessionTally {
  /** Counts one line, and returns what takes it back out (an unfinished last line is read again when the file grows). */
  note(line: LineFacts): () => void;
  facts(): SessionFacts;
}

/** A date and a time: a bare year or a number in a `timestamp` is not a moment to show. */
const MOMENT = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/;

const most = (a: TokenUse, b: TokenUse): TokenUse => ({ read: Math.max(a.read, b.read), cached: Math.max(a.cached, b.cached), written: Math.max(a.written, b.written) });

export function createSessionTally(): SessionTally {
  const models = new Set<string>();
  const byMessage = new Map<string, TokenUse>();
  let began: number | null = null;
  let latest: number | null = null;
  let read = 0;
  let cached = 0;
  let written = 0;
  let messages = 0;
  const add = (use: TokenUse, sign: 1 | -1): void => {
    read += sign * use.read;
    cached += sign * use.cached;
    written += sign * use.written;
    messages += sign;
  };
  return {
    note({ time, model, message, use }) {
      const was = { began, latest };
      const at = time !== undefined && MOMENT.test(time) ? Date.parse(time) : Number.NaN;
      if (!Number.isNaN(at)) {
        began = began === null ? at : Math.min(began, at);
        latest = latest === null ? at : Math.max(latest, at);
      }
      const newModel = model !== undefined && !models.has(model);
      if (newModel) models.add(model);
      const before = message === undefined ? undefined : byMessage.get(message);
      const now = use && before ? most(before, use) : use;
      if (now) {
        if (before) add(before, -1);
        add(now, 1);
        if (message !== undefined) byMessage.set(message, now);
      }
      return () => {
        ({ began, latest } = was);
        if (newModel) models.delete(model);
        if (!now) return;
        add(now, -1);
        if (before) add(before, 1);
        if (message === undefined) return;
        if (before) byMessage.set(message, before);
        else byMessage.delete(message);
      };
    },
    facts: () => ({ models: [...models], began, latest, tokens: messages === 0 ? null : { read, cached, written }, messages }),
  };
}
