// A draft's bytes, to and from a value: one line of JSON a person can read, then the bytes of every place, one place after
// another. Pure, but for the SHA-256, which the platform works out off the main thread.
//
// The line ends with `"sum"`, the SHA-256 of every byte of the draft but the sum itself: the line before it and the bytes
// below. So a draft with any byte changed or cut off is `damaged` and never read as another draft. A newer version of the
// format keeps that rule, which is how one is told from a damaged one.
//
// A draft over a file is version 1. One of a document that has no file (`over: null`) is version 2: it is the whole text, as
// one place over nothing, with what the document was called and where its Save as opens.
import { pageText } from '../document/encoding.ts';
import { fits, type Patch, type Place } from './patch.ts';

export const DRAFT_VERSION = 2;
/** What a draft over a file is written as: a Marxy that knows no other kind can still read it. */
const OVER_A_FILE = 1;

/** Bytes named without holding them: how long they are and their SHA-256. */
export interface Digest {
  readonly size: number;
  readonly sha256: string;
}

/** A place, and what is kept only to show it when it cannot be put back. */
export interface KeptPlace extends Place {
  /** Up to `LEAD_BYTES` that stood just before it. */
  readonly lead: Uint8Array;
  /** The first `WAS_BYTES` of what it replaced. */
  readonly was: Uint8Array;
}

export interface Draft {
  readonly path: string;
  /** When it was last written, ISO 8601. */
  readonly time: string;
  /** The start of Marxy that wrote it. */
  readonly run: string;
  /** The bytes the places are over. A draft goes back over exactly these and no others. Null for a document that has no file. */
  readonly over: Digest | null;
  readonly places: readonly KeptPlace[];
  /** What a save was about to write, when these places are exactly what it wrote; else null. */
  readonly saving: Digest | null;
  /** What a document with no file was called, and the folder its Save as opens in, when it was given either. */
  readonly label?: string;
  readonly saveIn?: string;
}

/**
 * The document's whole text, when the draft holds it: always for one with no file; for a file, when one place stands for all of
 * it, as it is written once the file is no longer the one it was typed on. Null for changes that are nothing without the file.
 */
export function wholeOf(draft: Pick<Draft, 'over' | 'places'>): Uint8Array | null {
  const [place, ...others] = draft.places;
  if (place === undefined || others.length > 0 || place.text.length === 0) return null;
  return place.from === 0 && place.to === (draft.over?.size ?? 0) ? place.text : null;
}

export type ReadDraft =
  | { readonly result: 'ok'; readonly draft: Draft }
  /** `path`, when it can be read, is only for saying which file it was: nothing else of a damaged draft is used. */
  | { readonly result: 'damaged'; readonly why: string; readonly path: string | null }
  | { readonly result: 'newer'; readonly path: string | null };

export const LEAD_BYTES = 200;
export const WAS_BYTES = 4096;

const encoder = new TextEncoder();
const NEWLINE = 0x0a;
/** `"sum":"` and 64 hex digits, `"}`: the end of every first line. */
const SUM_HEAD = ',"sum":"';
const SUM_LENGTH = SUM_HEAD.length + 64 + 2;

export async function sha256(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes as Uint8Array<ArrayBuffer>);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export const digestOf = async (bytes: Uint8Array): Promise<Digest> => ({ size: bytes.length, sha256: await sha256(bytes) });

/** Whether `bytes` are the ones `digest` names. The length is looked at first: most others are told apart by it. */
export const isDigestOf = async (digest: Digest, bytes: Uint8Array): Promise<boolean> => digest.size === bytes.length && digest.sha256 === (await sha256(bytes));

const inside = (byte: number | undefined): boolean => byte !== undefined && (byte & 0xc0) === 0x80;

/** `patch` with what shows it: the end of what stood before each place, and the start of what it replaced, in whole characters. */
export function keptPlaces(patch: Patch, disk: Uint8Array): KeptPlace[] {
  return patch.map((p) => {
    let start = Math.max(0, p.from - LEAD_BYTES);
    while (start < p.from && inside(disk[start])) start++;
    let end = Math.min(p.to, p.from + WAS_BYTES);
    if (end < p.to) while (end > p.from && inside(disk[end])) end--;
    return { ...p, lead: disk.slice(start, p.from), was: disk.slice(p.from, end) };
  });
}

function joined(parts: readonly Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

export async function encodeDraft(draft: Draft): Promise<Uint8Array> {
  const { path, time, run, over, places, saving, label, saveIn } = draft;
  const line = JSON.stringify({
    marxy: 'draft',
    version: over === null ? DRAFT_VERSION : OVER_A_FILE,
    path,
    time,
    run,
    ...(over === null ? { over: null, label, saveIn } : { over: { size: over.size, sha256: over.sha256 } }),
    places: places.map((p) => ({ from: p.from, to: p.to, lead: p.lead.length, was: p.was.length, text: p.text.length })),
    saving: saving === null ? null : { size: saving.size, sha256: saving.sha256 },
  });
  const head = encoder.encode(line.slice(0, -1));
  const body = joined(places.flatMap((p) => [p.lead, p.was, p.text]));
  const sum = await sha256(joined([head, body]));
  return joined([head, encoder.encode(`${SUM_HEAD}${sum}"}\n`), body]);
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isCount = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0;
const digestIn = (v: unknown): Digest | null =>
  isObject(v) && isCount(v.size) && typeof v.sha256 === 'string' && /^[0-9a-f]{64}$/.test(v.sha256) ? { size: v.size, sha256: v.sha256 } : null;

/** The path a damaged draft names, when its line can still be read that far. */
function pathIn(line: string): string | null {
  const found = /"path":("(?:[^"\\]|\\.)*")/.exec(line);
  if (!found) return null;
  try {
    const path: unknown = JSON.parse(found[1]!);
    return typeof path === 'string' && path !== '' ? path : null;
  } catch {
    return null;
  }
}

export async function decodeDraft(bytes: Uint8Array): Promise<ReadDraft> {
  const end = bytes.indexOf(NEWLINE);
  const line = pageText(end < 0 ? bytes.subarray(0, 64 * 1024) : bytes.subarray(0, end));
  const damaged = (why: string): ReadDraft => ({ result: 'damaged', why, path: pathIn(line) });
  if (end < SUM_LENGTH) return damaged('it has no first line');
  const tail = /^,"sum":"([0-9a-f]{64})"\}$/.exec(pageText(bytes.subarray(end - SUM_LENGTH, end)));
  if (!tail) return damaged('it has no sum');
  const body = bytes.subarray(end + 1);
  if ((await sha256(joined([bytes.subarray(0, end - SUM_LENGTH), body]))) !== tail[1]) return damaged('its sum is another');
  // Whole from here on: what does not read is a shape this version does not write.
  let raw: unknown;
  try {
    raw = JSON.parse(line);
  } catch {
    return damaged('its first line is not JSON');
  }
  if (!isObject(raw) || raw.marxy !== 'draft') return damaged('it is not a draft');
  if (typeof raw.version === 'number' && raw.version > DRAFT_VERSION) return { result: 'newer', path: typeof raw.path === 'string' ? raw.path : null };
  const noFile = raw.version === DRAFT_VERSION && raw.over === null;
  const over = noFile ? null : digestIn(raw.over);
  const saving = raw.saving === null ? null : digestIn(raw.saving);
  if ((!noFile && raw.version !== OVER_A_FILE) || typeof raw.path !== 'string' || raw.path === '' || typeof raw.time !== 'string' || typeof raw.run !== 'string' || (over === null && !noFile) || (saving === null && raw.saving !== null) || !Array.isArray(raw.places)) {
    return damaged('its first line lacks something');
  }
  const places: KeptPlace[] = [];
  let at = 0;
  for (const p of raw.places as unknown[]) {
    if (!isObject(p) || !isCount(p.from) || !isCount(p.to) || !isCount(p.lead) || !isCount(p.was) || !isCount(p.text)) return damaged('a place in it lacks something');
    const [lead, was, text] = [at, at + p.lead, at + p.lead + p.was];
    at = text + p.text;
    places.push({ from: p.from, to: p.to, lead: body.slice(lead, was), was: body.slice(was, text), text: body.slice(text, at) });
  }
  if (at !== body.length || !fits(places, over?.size ?? 0)) return damaged('its places do not fit');
  if (noFile && wholeOf({ over, places }) === null) return damaged('it holds no text');
  const named = noFile ? { ...(typeof raw.label === 'string' && { label: raw.label }), ...(typeof raw.saveIn === 'string' && { saveIn: raw.saveIn }) } : {};
  return { result: 'ok', draft: { path: raw.path, time: raw.time, run: raw.run, over, places, saving, ...named } };
}

