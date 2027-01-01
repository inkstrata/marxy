// The sentence at the top of an archive's page: what it is, how big, what it reads like, what needs care, and what the
// filter keeps.
import { careSentence, sumWords, type ArchiveLede, type ArchiveSums } from '@marxy/core/src/viewer/archive.ts';
import type { CareSaid } from '@marxy/core/src/viewer/archive-care.ts';
import type { ArchiveListing } from '@marxy/shell-api';
import { el, plural } from '../frame/dom.ts';
import { setMarked } from '../frame/model/metadata-marks.ts';
import { sizeWords } from '@marxy/core';

const ONE_STREAM: Readonly<Record<string, string>> = { gz: 'gzip', bz2: 'bzip2', xz: 'xz', zst: 'Zstandard' };

export interface LedeInput {
  readonly listing: ArchiveListing;
  readonly lede: ArchiveLede;
  readonly sums: ArchiveSums;
  readonly said: string | undefined;
  readonly single: boolean;
  /** A lone file's unpacked size once read whole, else null. */
  readonly readSize: number | null;
  readonly care: ReadonlyMap<number, readonly CareSaid[]>;
  /** The filter's words ("Showing 3 of 25 files…"), when one is on. */
  readonly filterWords: string | null;
}

export function drawLede(into: HTMLElement, d: LedeInput): void {
  const { listing, lede, sums } = d;
  into.replaceChildren();
  if (d.said) into.append(el('span', 'marxy-arch-said', d.said), ' ');
  if (lede.files === 0 && listing.entries.length === 0) {
    into.append(`${lede.form}${sums.short ? '. None of its entries is listed.' : ' with nothing in it: it holds no entries.'} ${sizeWords(lede.inFile)} in the file.`);
    return;
  }
  if (d.single) {
    const e = listing.entries[0]!;
    const b = el('b', 'marxy-arch-wrap');
    setMarked(b, e.path);
    const size = d.readSize ?? e.size;
    const unpacked = size === null ? 'its unpacked size not said' : `${sizeWords(size)} unpacked`;
    into.append(`A ${ONE_STREAM[listing.format] ?? listing.format} stream of one file: `, b, `. ${sizeWords(listing.size)} in the file, ${unpacked}. It is read below as what it is.`);
    return;
  }
  if (lede.files === 0) {
    into.append(`${lede.form}: ${plural(sums.folders, 'folder')}, no files${sums.short ? ' listed' : ''}. ${sizeWords(lede.inFile)} in the file.`);
    return;
  }
  into.append(`${lede.form}: ${plural(lede.files, 'file')}${lede.folders > 0 ? ` in ${plural(lede.folders, 'folder')}` : ''}`);
  if (lede.wrap) {
    const b = el('b', 'marxy-arch-wrap');
    setMarked(b, lede.wrap);
    into.append(', all inside ', b);
  }
  const unpacked = sums.short && sums.unpacked === 0 ? 'its unpacked size not said' : `${sumWords(sums.unpacked, sums.short)} unpacked`;
  into.append(`. ${sizeWords(lede.inFile)} in the file, ${unpacked}.`);
  if (lede.shape) into.append(` It reads like ${lede.shape.what}: ${lede.shape.by} is at its root.`);
  if (lede.comment) into.append(` Its comment: “${lede.comment}”`);
  let encrypted = 0;
  let careful = 0;
  for (const [i, list] of d.care) {
    if (listing.entries[i]?.encrypted) encrypted++;
    if (list.some((c) => c.care !== 'encrypted')) careful++;
  }
  const warn = careSentence(encrypted, careful);
  if (warn) into.append(' ', el('span', 'marxy-arch-warn', warn));
  if (d.filterWords) into.append(' ', el('span', 'marxy-arch-showing', d.filterWords));
}
