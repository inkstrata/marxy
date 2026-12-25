// The changes a document holds over the bytes on disk, as a short list of places: from byte `from` to byte `to` of the
// disk's bytes, `text` stands instead. It is kept up to date from the splices the store makes, one at a time, so it
// never reads the file: one word mended at each end of a 5 MB file is two places and a few bytes.
//
// Pure: no shell, no DOM. The one rule everything else stands on: `over(patch, disk)` is the document, exactly.

/** `[from, to)` of the disk's bytes, replaced by `text`. */
export interface Place {
  readonly from: number;
  readonly to: number;
  readonly text: Uint8Array;
}

/** In order, with at least one untouched byte of the disk between two places. */
export type Patch = readonly Place[];

/** `[start, end)` of the bytes a patch gives, replaced by `text`. */
export interface Splice {
  readonly start: number;
  readonly end: number;
  readonly text: Uint8Array;
}

/** What a view holds typed that its store has not been given yet. */
export interface TypedText {
  /** The bytes it was typed over: the store's own, unless this view is held apart from it. */
  readonly over: { readonly bytes: Uint8Array };
  readonly splices: readonly Splice[];
  /** The document's whole text as the view holds it (the file's own line separator, no byte-order mark); null when it holds one block. Reads the file. */
  readonly text: (() => string) | null;
}

export const NOTHING: Patch = [];

/** More places than this are joined with what lies between them, so a replace over a whole file is not a list as long as the file. */
export const MAX_PLACES = 4096;

const lengthens = (p: Place): number => p.text.length - (p.to - p.from);

/** A byte that is inside a UTF-8 character, or one that is not UTF-8 and looks so: a place never starts or ends before one. */
const inside = (bytes: Uint8Array, at: number): boolean => at < bytes.length && (bytes[at]! & 0xc0) === 0x80;

/** `place` without the bytes at its ends that are the disk's own, cut only between characters; null when nothing is left of it. */
function trimmed(disk: Uint8Array, place: Place): Place | null {
  const { from, to, text } = place;
  const most = Math.min(to - from, text.length);
  let head = 0;
  while (head < most && text[head] === disk[from + head]) head++;
  if (head === most && to - from === text.length) return null;
  while (head > 0 && (inside(text, head) || inside(disk, from + head))) head--;
  let tail = 0;
  while (tail < most - head && text[text.length - 1 - tail] === disk[to - 1 - tail]) tail++;
  while (tail > 0 && (inside(text, text.length - tail) || inside(disk, to - tail))) tail--;
  return head === 0 && tail === 0 ? place : { from: from + head, to: to - tail, text: text.slice(head, text.length - tail) };
}

/**
 * `patch` after `splices`: all of them over the same bytes (the ones `patch` gives now), in order and not overlapping, as one
 * editor change makes them. A place equal to the disk's bytes again leaves the list. The work is on the two lists and the
 * text of the places a splice touches, never on the file.
 */
export function thenAll(patch: Patch, disk: Uint8Array, splices: readonly Splice[]): Patch {
  if (splices.length === 0) return patch;
  const out: Place[] = [];
  /** How much longer the places before `i` made the bytes. */
  let shift = 0;
  let i = 0;
  let k = 0;
  while (i < patch.length || k < splices.length) {
    const place = patch[i];
    const splice = splices[k];
    const at = place === undefined ? Infinity : place.from + shift;
    // Untouched by any splice left: as it was.
    if (place !== undefined && (splice === undefined || at + place.text.length < splice.start)) {
      out.push(place);
      shift += lengthens(place);
      i++;
      continue;
    }
    // A run of places and splices that touch, one after another: one place.
    const start = Math.min(at, splice!.start);
    const from = start - shift;
    let end = start;
    const parts: Uint8Array[] = [];
    let length = 0;
    /** Everything before this is in `parts`, or taken out by a splice. */
    let done = start;
    const add = (part: Uint8Array): void => {
      if (part.length === 0) return;
      parts.push(part);
      length += part.length;
    };
    let current: { readonly at: number; readonly text: Uint8Array } | null = null;
    /** What the places gave of `[done, upTo)`. */
    const copy = (upTo: number): void => {
      if (current !== null && done < upTo) add(current.text.subarray(done - current.at, Math.min(upTo - current.at, current.text.length)));
      done = Math.max(done, upTo);
    };
    for (;;) {
      const p = patch[i];
      const s = splices[k];
      const pAt = p === undefined ? Infinity : p.from + shift;
      const sAt = s === undefined ? Infinity : s.start;
      if (Math.min(pAt, sAt) > end || (p === undefined && s === undefined)) break;
      if (pAt <= sAt) {
        // The bytes of the place before this one end where this one begins, or a splice took what lies between.
        copy(pAt);
        current = { at: pAt, text: p!.text };
        end = Math.max(end, pAt + p!.text.length);
        shift += lengthens(p!);
        i++;
      } else {
        copy(sAt);
        add(s!.text);
        // A place that begins inside the splice gives only what is left of it after the splice's end.
        while (i < patch.length && patch[i]!.from + shift <= s!.end) {
          const under = patch[i]!;
          const underAt = under.from + shift;
          current = { at: underAt, text: under.text };
          end = Math.max(end, underAt + under.text.length);
          shift += lengthens(under);
          i++;
        }
        done = Math.max(done, s!.end);
        end = Math.max(end, s!.end);
        k++;
      }
    }
    copy(end);
    const text = new Uint8Array(length);
    let o = 0;
    for (const part of parts) {
      text.set(part, o);
      o += part.length;
    }
    const joined = trimmed(disk, { from, to: end - shift, text });
    if (joined !== null) out.push(joined);
  }
  return out.length > MAX_PLACES ? fewer(out, disk) : out;
}

/** `patch` after one splice of the bytes it gives. */
export const thenOne = (patch: Patch, disk: Uint8Array, splice: Splice): Patch => thenAll(patch, disk, [splice]);

/** The same bytes in at most half of `MAX_PLACES` places: neighbours are joined with what lies between them. */
function fewer(patch: Patch, disk: Uint8Array): Patch {
  const each = Math.ceil(patch.length / (MAX_PLACES / 2));
  const out: Place[] = [];
  for (let i = 0; i < patch.length; i += each) out.push(asOne(patch.slice(i, i + each), disk)!);
  return out;
}

/** How long the bytes are that `patch` gives. */
export const lengthOver = (patch: Patch, disk: Uint8Array): number => patch.reduce((n, p) => n + lengthens(p), disk.length);

/** The bytes typed, all places together. */
export const typedBytes = (patch: Patch): number => patch.reduce((n, p) => n + p.text.length, 0);

/** The document: the disk's bytes with every place put in. */
export function over(patch: Patch, disk: Uint8Array): Uint8Array {
  return stretch(patch, disk, 0, disk.length);
}

/** `over`, for `[from, to)` of the disk's bytes, which holds every place of `patch` whole. */
function stretch(patch: Patch, disk: Uint8Array, from: number, to: number): Uint8Array {
  const out = new Uint8Array(patch.reduce((n, p) => n + lengthens(p), to - from));
  let read = from;
  let write = 0;
  for (const p of patch) {
    out.set(disk.subarray(read, p.from), write);
    write += p.from - read;
    out.set(p.text, write);
    write += p.text.length;
    read = p.to;
  }
  out.set(disk.subarray(read, to), write);
  return out;
}

/** The whole patch as one place, from its first byte to its last; null when there is none. */
export function asOne(patch: Patch, disk: Uint8Array): Place | null {
  const first = patch[0];
  const last = patch.at(-1);
  if (first === undefined || last === undefined) return null;
  return { from: first.from, to: last.to, text: patch.length === 1 ? first.text : stretch(patch, disk, first.from, last.to) };
}

/** `place` begun and ended between characters of the disk's bytes, for a splice that may not cut one. */
export function wholeCharacters(place: Place, disk: Uint8Array): Place {
  let { from, to } = place;
  while (from > 0 && inside(disk, from)) from--;
  while (inside(disk, to)) to++;
  if (from === place.from && to === place.to) return place;
  return { from, to, text: stretch([place], disk, from, to) };
}

/** Whether `patch` gives the disk's own bytes: possible with places in it (one `a` typed before `aa`, another taken out after). */
export function givesDisk(patch: Patch, disk: Uint8Array): boolean {
  if (patch.length === 0) return true;
  if (lengthOver(patch, disk) !== disk.length) return false;
  const one = asOne(patch, disk)!;
  return one.text.length === one.to - one.from && one.text.every((byte, i) => byte === disk[one.from + i]);
}

/** `after` over `before` as at most one place, for bytes whose changes nobody followed. Reads both. */
export function between(before: Uint8Array, after: Uint8Array): Patch {
  const place = trimmed(before, { from: 0, to: before.length, text: after });
  return place === null ? NOTHING : [place];
}

/** Whether every place is where a place can be over `size` bytes: what is read from a file is checked before it is used. */
export function fits(patch: Patch, size: number): boolean {
  let least = 0;
  for (const p of patch) {
    if (!Number.isSafeInteger(p.from) || !Number.isSafeInteger(p.to) || p.from < least || p.to < p.from || p.to > size) return false;
    least = p.to + 1;
  }
  return true;
}
