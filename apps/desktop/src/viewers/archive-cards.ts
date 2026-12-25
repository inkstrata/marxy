// The cards an archive adds to the panel: its contents (format, unpacked size, the largest entries), its own comment, and
// the count by what each entry reads as.
import { ratioOf, ratioWords, sumWords } from '@marxy/core/src/viewer/archive.ts';
import { archiveSizes, packsNoSmaller, type ArchiveSizes } from '@marxy/core/src/viewer/archive-sizes.ts';
import type { ArchiveLede, ArchiveNode, ArchiveSums } from '@marxy/core/src/viewer/archive.ts';
import type { CareSaid } from '@marxy/core/src/viewer/archive-care.ts';
import type { EntryReading } from '@marxy/core/src/viewer/archive-reading.ts';
import { basename } from '@marxy/core/src/index-model/paths.ts';
import type { ArchiveEntry, ArchiveListing } from '@marxy/shell-api';
import { el, factRow, plural } from '../frame/dom.ts';
import { setMarked, spokenText } from '../frame/model/metadata-marks.ts';
import type { CardDef } from '../frame/cards/types.ts';
import { n2 } from './archive-state.ts';
import { sizeTitle, sizeWords } from '@marxy/core';


export interface ArchiveCardsDeps {
  readonly listing: ArchiveListing;
  readonly sums: ArchiveSums;
  /** A lone file's unpacked size once the page has read all of it. */
  readonly readSize: () => number | null;
  readonly tree: ArchiveNode;
  readonly lede: ArchiveLede;
  readonly readingOf: (e: ArchiveEntry) => EntryReading;
  readonly care: () => ReadonlyMap<number, readonly CareSaid[]>;
  /** The cursor goes to the entry with this index. */
  readonly goToIndex: (index: number) => void;
  /** Changes when the readings do, so the sizes by kind are worked out again. */
  readonly rev: () => number;
}

interface Ranked {
  readonly name: string;
  readonly tail: string;
  readonly title: string;
  /** 0 to 1: the bar's length against the list's largest. */
  readonly share: number;
  /** A file: the row goes to it. */
  readonly index?: number;
}

/** A ranked list with bars, under its heading; nothing when there is nothing to rank. At most `RANKED` rows are drawn. */
function rankList(into: HTMLElement, heading: string, rows: readonly Ranked[], go?: (index: number) => void): void {
  if (rows.length === 0) return;
  into.append(el('p', 'marxy-card-sub', heading));
  const list = el('div', 'marxy-arch-rank');
  for (const r of rows) {
    const row = r.index !== undefined ? el('button', 'marxy-arch-big marxy-arch-ranked') : el('div', 'marxy-arch-ranked');
    if (row instanceof HTMLButtonElement) row.type = 'button';
    row.title = r.title;
    const nm = el('span', 'marxy-arch-big-name');
    setMarked(nm, r.name);
    const bar = el('span', 'marxy-rank-bar');
    const fill = el('i');
    fill.style.width = `${Math.max(2, Math.round((Number.isFinite(r.share) ? r.share : 0) * 100))}%`;
    bar.append(fill);
    row.append(nm, el('span', 'marxy-arch-big-size', r.tail), bar);
    const at = r.index;
    if (at !== undefined && go) row.addEventListener('click', () => go(at));
    list.append(row);
  }
  into.append(list);
}

export function archiveCards(d: ArchiveCardsDeps): { readonly contents: CardDef; readonly written: CardDef; readonly holds: CardDef } {
  const { listing, sums, lede } = d;

  // One pass over the listing per version of the readings; the card draws the few rows that rank.
  let sized: { rev: number; sizes: ArchiveSizes } | null = null;
  const sizesOf = (): ArchiveSizes => {
    const rev = d.rev();
    if (sized?.rev !== rev) sized = { rev, sizes: archiveSizes(listing, (e) => d.readingOf(e as ArchiveEntry).group, d.tree) };
    return sized.sizes;
  };

  function unpackedRow(): HTMLElement {
    const read = d.readSize();
    const bytes = read ?? sums.unpacked;
    const short = read === null && sums.short;
    if (sums.files === 0 && !short) return factRow('unpacked', sums.folders > 0 ? 'nothing: it holds folders and no files' : 'nothing');
    // A part of the whole gives no ratio: the file on disk is all of it.
    const ratio = short ? null : ratioWords(bytes, listing.size);
    return factRow('unpacked', ratio ? `${sumWords(bytes, short)} · ${ratio}` : sumWords(bytes, short), short && bytes === 0 ? undefined : sizeTitle(bytes));
  }

  const contents: CardDef = {
    id: 'contents',
    title: () => 'Archive',
    detail: () => (sums.files === 0 && sums.folders > 0 ? plural(sums.folders, 'folder') : plural(sums.files, 'file')),
    relevant: () => true,
    render(cardBody) {
      cardBody.append(factRow('format', listing.format), unpackedRow());
      if (listing.format === 'zip' || listing.format === '7z' || listing.format === 'rar') cardBody.append(factRow('locked', sums.encrypted === 0 ? 'none of it' : `${n2(sums.encrypted)} ${sums.encrypted === 1 ? 'entry is' : 'entries are'} encrypted`));
      if (sums.packed !== null) cardBody.append(factRow('packed', sumWords(sums.packed, sums.short), sizeTitle(sums.packed)));
      if (listing.comment) cardBody.append(factRow('comment', listing.comment));
      cardBody.append(factRow('extracted', 'never; an entry opens into memory on request'));
      if (listing.truncated) cardBody.append(factRow('listed', listing.truncated));
      const z = sizesOf();
      if (z.noSmaller && z.noSmaller.files > 0) cardBody.append(factRow('not smaller packed', `${plural(z.noSmaller.files, 'file')}, ${sizeWords(z.noSmaller.bytes)}`, sizeTitle(z.noSmaller.bytes)));
      // What has no size said, or is not listed, cannot be ranked, so the lists say what they go by.
      const said = sums.unsaid > 0 ? ', of the sizes said' : sums.short ? ', of what is listed' : '';
      // The rest folded into one row can hold more than the largest kind.
      const top = z.kinds.reduce((most, k) => Math.max(most, k.bytes), 0);
      if (top > 0 || sums.unsaid === 0) rankList(cardBody, `By kind${said}`, z.kinds.map((k) => ({ name: k.kind, tail: `${sumWords(k.bytes, k.short)} · ${n2(k.files)}`, title: k.short ? '' : sizeTitle(k.bytes), share: k.bytes / top })));
      const topFolder = z.folders[0]?.bytes ?? 0;
      rankList(cardBody, `Biggest folders${said}`, z.folders.map((f) => ({ name: f.path, tail: sumWords(f.bytes, f.short), title: f.short ? '' : sizeTitle(f.bytes), share: f.bytes / topFolder })));
      const topFile = z.files[0]?.size ?? 0;
      rankList(
        cardBody,
        `Biggest files${said}`,
        z.files.map((e) => {
          const size = e.size ?? 0;
          const how = packsNoSmaller(e) ? 'not smaller packed' : e.packed !== null ? `${sizeWords(e.packed)} packed${ratioOf(size, e.packed) ? ` · ${ratioOf(size, e.packed)}` : ''}` : '';
          return { name: basename(e.path), tail: how ? `${sizeWords(size)} · ${how}` : sizeWords(size), title: spokenText(e.path), share: size / topFile, index: e.index };
        }),
        d.goToIndex,
      );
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
