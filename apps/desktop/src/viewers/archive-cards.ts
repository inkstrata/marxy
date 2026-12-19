// The cards an archive adds to the panel: its contents (format, unpacked size, the largest entries), its own comment, and
// the count by what each entry reads as.
import { largestEntries, ratioWords } from '@marxy/core/src/viewer/archive.ts';
import type { ArchiveLede, ArchiveSums } from '@marxy/core/src/viewer/archive.ts';
import type { CareSaid } from '@marxy/core/src/viewer/archive-care.ts';
import type { EntryReading } from '@marxy/core/src/viewer/archive-reading.ts';
import { basename } from '@marxy/core/src/index-model/paths.ts';
import type { ArchiveEntry, ArchiveListing } from '@marxy/shell-api';
import { el, factRow } from '../frame/dom.ts';
import { setMarked, spokenText } from '../frame/model/metadata-marks.ts';
import type { CardDef } from '../frame/cards/types.ts';
import { n2 } from './archive-state.ts';
import { sizeTitle, sizeWords } from '@marxy/core';


export interface ArchiveCardsDeps {
  readonly listing: ArchiveListing;
  readonly sums: ArchiveSums;
  readonly lede: ArchiveLede;
  readonly readingOf: (e: ArchiveEntry) => EntryReading;
  readonly care: () => ReadonlyMap<number, readonly CareSaid[]>;
  /** The cursor goes to the entry with this index. */
  readonly goToIndex: (index: number) => void;
}

export function archiveCards(d: ArchiveCardsDeps): { readonly contents: CardDef; readonly written: CardDef; readonly holds: CardDef } {
  const { listing, sums, lede } = d;

  const contents: CardDef = {
    id: 'contents',
    title: () => 'Archive',
    detail: () => `${n2(sums.files)} ${sums.files === 1 ? 'file' : 'files'}`,
    relevant: () => true,
    render(cardBody) {
      const unpacked = sums.unknownSize && sums.unpacked === 0 ? 'not said' : sizeWords(sums.unpacked);
      const ratio = ratioWords(sums.unpacked, listing.size);
      cardBody.append(factRow('format', listing.format), factRow('unpacked', ratio ? `${unpacked} · ${ratio}` : unpacked, sums.unknownSize && sums.unpacked === 0 ? undefined : sizeTitle(sums.unpacked)));
      if (listing.format === 'zip' || listing.format === '7z' || listing.format === 'rar') cardBody.append(factRow('locked', sums.encrypted === 0 ? 'none of it' : `${n2(sums.encrypted)} ${sums.encrypted === 1 ? 'entry is' : 'entries are'} encrypted`));
      if (listing.comment) cardBody.append(factRow('comment', listing.comment));
      cardBody.append(factRow('extracted', 'never; an entry opens into memory on request'));
      if (listing.truncated) cardBody.append(factRow('listed', listing.truncated));
      const big = largestEntries(listing);
      if (big.length === 0) return;
      cardBody.append(el('p', 'marxy-card-sub', 'Largest'));
      const list = el('div', 'marxy-arch-largest');
      for (const e of big) {
        const b = el('button', 'marxy-arch-big');
        b.type = 'button';
        b.title = spokenText(e.path);
        const nm = el('span', 'marxy-arch-big-name');
        setMarked(nm, basename(e.path));
        const sz = el('span', 'marxy-arch-big-size', sizeWords(e.size ?? 0));
        sz.title = sizeTitle(e.size ?? 0);
        b.append(nm, sz);
        b.addEventListener('click', () => d.goToIndex(e.index));
        list.append(b);
      }
      cardBody.append(list);
    },
  };

  // Metadata's "Written in it": the archive's own comment.
  const written: CardDef = {
    id: 'frontmatter',
    title: () => 'its comment',
    relevant: () => listing.comment !== null,
    render(body) {
      if (listing.comment) body.append(factRow('Comment', listing.comment));
    },
  };

  // Metadata's "It holds": files, folders, a count by kind of reading, and what needs care.
  const holds: CardDef = {
    id: 'notes',
    title: () => 'by what each reads as',
    relevant: () => true,
    render(body) {
      const groups = new Map<string, number>();
      for (const e of listing.entries) {
        if (e.kind === 'dir') continue;
        const g = d.readingOf(e).group;
        groups.set(g, (groups.get(g) ?? 0) + 1);
      }
      body.append(factRow('Files', n2(sums.files)), factRow('Folders', n2(lede.folders)));
      for (const [g, count] of [...groups].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))) body.append(factRow(g, n2(count)));
      const careful = [...d.care().values()].filter((list) => list.some((c) => c.care !== 'encrypted')).length;
      if (careful > 0) body.append(factRow('Need a careful look', n2(careful)));
    },
  };

  return { contents, written, holds };
}
