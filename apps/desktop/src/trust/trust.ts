// Per-document grants in trust.json: its HTML drawn in the page (`html`), and its own scripts run (`run`).
import { normalizePath } from '@marxy/core/src/index-model/paths.ts';
import { remapRecord, type PathMove } from '../files/moved.ts';

export const TRUST_FILE_VERSION = 1;
export const TRUST_LRU_CAP = 2000;

export interface DocumentGrants {
  readonly html: boolean;
  /** An HTML page's scripts run when it is opened. Only written when they do. */
  readonly run?: true;
  readonly at: number;
}

export interface TrustEnvelope {
  readonly version: number;
  readonly documents: Record<string, DocumentGrants>;
}

export type Grants = Pick<DocumentGrants, 'html'>;
/** One grant given or taken back; the file's other one stands. */
export type GrantChange = { readonly html: boolean } | { readonly run: boolean };

export type LoadTrustResult =
  | { readonly kind: 'ok'; readonly envelope: TrustEnvelope; readonly quarantineBytes?: Uint8Array }
  | { readonly kind: 'quarantined'; readonly envelope: TrustEnvelope; readonly quarantineBytes: Uint8Array };

export function emptyTrustEnvelope(): TrustEnvelope {
  return { version: TRUST_FILE_VERSION, documents: {} };
}

export function quarantinePathFor(trustPath: string, nowMs = Date.now()): string {
  return `${trustPath}.bad-${nowMs}`;
}

export function parseTrustFile(bytes: Uint8Array): LoadTrustResult {
  const fresh = emptyTrustEnvelope();
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return { kind: 'quarantined', envelope: fresh, quarantineBytes: bytes.slice() };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { kind: 'quarantined', envelope: fresh, quarantineBytes: bytes.slice() };
  }
  if (typeof parsed !== 'object' || parsed === null) {
    return { kind: 'quarantined', envelope: fresh, quarantineBytes: bytes.slice() };
  }
  const version = (parsed as { version?: unknown }).version;
  if (typeof version !== 'number') {
    return { kind: 'quarantined', envelope: fresh, quarantineBytes: bytes.slice() };
  }
  const raw = (parsed as { documents?: unknown }).documents;
  if (raw !== undefined && (typeof raw !== 'object' || raw === null)) {
    return { kind: 'quarantined', envelope: fresh, quarantineBytes: bytes.slice() };
  }
  const documents: Record<string, DocumentGrants> = {};
  if (raw && typeof raw === 'object') {
    for (const [path, entry] of Object.entries(raw as Record<string, unknown>)) {
      const stored = normalizeEntry(entry);
      // Builds before the shell spelled Windows paths with slashes kept backslash keys; the later grant wins a clash.
      const key = normalizePath(path);
      if (stored && !(documents[key] && documents[key].at >= stored.at)) documents[key] = stored;
    }
  }
  const envelopeVersion = version > TRUST_FILE_VERSION ? version : TRUST_FILE_VERSION;
  return { kind: 'ok', envelope: { version: envelopeVersion, documents } };
}

/**
 * Reads one stored entry. An `imageHosts` field written by an older Marxy is ignored: nothing ever loaded
 * images from it, and it is dropped from the file the next time a grant or revoke writes it.
 */
function normalizeEntry(entry: unknown): DocumentGrants | null {
  if (typeof entry !== 'object' || entry === null) return null;
  const e = entry as Record<string, unknown>;
  if (e.html !== true && e.run !== true) return null;
  const at = typeof e.at === 'number' ? e.at : Date.now();
  return { html: e.html === true, ...(e.run === true ? { run: true as const } : {}), at };
}

export function serializeTrustFile(envelope: TrustEnvelope): Uint8Array {
  const body = JSON.stringify(envelope, null, 2);
  return new TextEncoder().encode(`${body}\n`);
}

function upsertDocument(
  envelope: TrustEnvelope,
  path: string,
  change: GrantChange,
): TrustEnvelope {
  const at = Date.now();
  const had = envelope.documents[path];
  const html = 'html' in change ? change.html : had?.html === true;
  const run = 'run' in change ? change.run : had?.run === true;
  const documents: Record<string, DocumentGrants> = { ...envelope.documents, [path]: { html, ...(run ? { run: true as const } : {}), at } };
  if (!html && !run) delete documents[path];
  const keys = Object.keys(documents);
  if (keys.length <= TRUST_LRU_CAP) return { ...envelope, documents };
  const drop = keys
    .sort((a, b) => documents[a].at - documents[b].at)
    .slice(0, keys.length - TRUST_LRU_CAP);
  for (const key of drop) delete documents[key];
  return { ...envelope, documents };
}

export interface TrustWriter {
  write(bytes: Uint8Array): Promise<void>;
}

export interface TrustStore {
  grantsFor(path: string): Grants;
  /** Whether the page's own scripts run. */
  runs(path: string): boolean;
  /**
   * Resolves true once the change is in memory and on disk; false when trust.json comes from a newer
   * Marxy and is left untouched. Rejects, with the in-memory state put back, when the write fails.
   */
  grant(path: string, change: GrantChange): Promise<boolean>;
  revoke(path: string, what: 'html' | 'run'): Promise<boolean>;
  /**
   * A file or folder moved: what was granted to each file under it is granted to it at its new path, and what was granted to a
   * name it lands on (another file's, now replaced) is gone. Same answer as `grant`.
   */
  move(move: PathMove): Promise<boolean>;
  /** Every file something is granted to. */
  paths(): readonly string[];
  readonly newerVersion: boolean;
}

export function createTrustStore(
  envelope: TrustEnvelope,
  write: TrustWriter['write'],
  opts?: { readonly newerVersion?: boolean },
): TrustStore {
  // `committed` is what trust.json holds; `state` is what readers see, which runs ahead of it while writes
  // are queued.
  let committed = envelope;
  let state = envelope;
  const newerVersion = opts?.newerVersion === true || envelope.version > TRUST_FILE_VERSION;
  // Writes run one after another in the order the changes were made, so two grants started together
  // cannot land on disk out of order and leave the older state as the file. Each change is computed
  // inside the queue from the last committed state, so a failed write leaves no trace in a later one.
  let queue: Promise<void> = Promise.resolve();
  let pending = 0;
  type Change = (base: TrustEnvelope) => TrustEnvelope | null;
  const persist = async (change: Change): Promise<boolean> => {
    const optimistic = change(state);
    if (optimistic !== null) state = optimistic;
    pending += 1;
    const done = queue.then(async () => {
      const next = change(committed);
      if (next === null) return;
      await write(serializeTrustFile(next));
      committed = next;
    });
    queue = done.catch(() => undefined);
    try {
      await done;
    } finally {
      pending -= 1;
      if (pending === 0) state = committed;
    }
    return true;
  };
  return {
    newerVersion,
    grantsFor(path: string): Grants {
      const entry = state.documents[path];
      return { html: entry?.html === true };
    },
    runs: (path) => state.documents[path]?.run === true,
    async grant(path, change) {
      if (newerVersion) return false;
      return persist((base) => upsertDocument(base, path, change));
    },
    async move(move) {
      if (newerVersion) return false;
      return persist((base) => {
        const documents = remapRecord(base.documents, move);
        return documents === null ? null : { ...base, documents };
      });
    },
    paths: () => Object.keys(state.documents),
    async revoke(path, what) {
      if (newerVersion) return false;
      return persist((base) => (base.documents[path] ? upsertDocument(base, path, what === 'html' ? { html: false } : { run: false }) : null));
    },
  };
}

export interface TrustIo {
  readFile(path: string): Promise<Uint8Array>;
  writeFileAtomic(path: string, bytes: Uint8Array): Promise<void>;
  dataDirectory(): Promise<string>;
}

function isNotFound(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { code?: unknown }).code === 'not-found';
}

export async function loadTrust(io: TrustIo): Promise<TrustStore> {
  const filePath = `${(await io.dataDirectory()).replace(/\/$/, '')}/trust.json`;
  let bytes: Uint8Array;
  try {
    bytes = await io.readFile(filePath);
  } catch (err) {
    // Only a file that is not there starts empty. Any other failure (EIO, EMFILE, a flaky volume) means
    // trust.json may well exist: rethrow rather than install a writer whose first grant would replace
    // every other document's grant. The controller then holds no store and trusts nothing this session.
    if (isNotFound(err)) {
      return createTrustStore(emptyTrustEnvelope(), (b) => io.writeFileAtomic(filePath, b));
    }
    throw err;
  }
  const loaded = parseTrustFile(bytes);
  if (loaded.kind === 'quarantined') {
    const bad = quarantinePathFor(filePath);
    await io.writeFileAtomic(bad, loaded.quarantineBytes);
    await io.writeFileAtomic(filePath, serializeTrustFile(loaded.envelope));
    return createTrustStore(loaded.envelope, (b) => io.writeFileAtomic(filePath, b));
  }
  const newerVersion = loaded.envelope.version > TRUST_FILE_VERSION;
  return createTrustStore(loaded.envelope, (b) => io.writeFileAtomic(filePath, b), { newerVersion });
}
