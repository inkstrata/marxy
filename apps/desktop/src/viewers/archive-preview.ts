// The preview of an archive's page: the head for the entry under the cursor, and the body under it (the entry drawn by
// the viewer of its own kind, or a folder's files as tiles), made once the cursor has rested.
import { entryBar, entryDate, sumWords, visibleRows, type ArchiveNode } from '@marxy/core/src/viewer/archive.ts';
import type { ArchiveEntry } from '@marxy/shell-api';
import { el, plural } from '../frame/dom.ts';
import { setMarked } from '../frame/model/metadata-marks.ts';
import { partsGoTo } from '../parts/cursor.ts';
import { entryShell } from './archive-entries.ts';
import { folderTiles } from './archive-sheet.ts';
import { createEmbed, type EmbedLink } from './embed.ts';
import { viewerChanged } from './signal.ts';
import { cap1, n2, PREVIEW_PAUSE, type ArchiveCtx } from './archive-state.ts';
import { sizeWords } from '@marxy/core';

export interface PreviewApi {
  drawHead(): void;
  /** The body follows `n` (null: the entry shown with no cursor) once the cursor has rested; `now` skips the pause. */
  wantPreview(n: ArchiveNode | null, now?: boolean): void;
  dropFolder(): void;
  /** A link in the preview to another entry of the archive: the cursor goes there, to the part that holds the line it cites. */
  followLink(ev: Event): void;
}

export function createPreview(c: ArchiveCtx): PreviewApi {
  const { s, top, nodes, idOf, shown, readings, shell, previewPool } = c;

  /** The line a followed link cites, until its entry is shown or the cursor goes elsewhere. */
  let landing: { readonly id: string; readonly line: number } | null = null;

  /** The cursor put on the part of the shown entry that holds the line a link cited; it stays on the entry when none does. */
  function land(): void {
    const to = landing;
    const n = s.shownEntry ? c.byIndex.get(s.shownEntry.index) : undefined;
    if (!to || !n || !c.focused()) return;
    landing = null;
    if (idOf(n) !== to.id) return;
    const unit = c.innerParts.onLine(c.single ? null : c.api.entryParts().find(to.id), to.id, to.line);
    if (unit) partsGoTo(unit.id);
  }

  /** The entry the preview shows with no cursor: the README at the top, else the first file. */
  function firstShown(): ArchiveNode | null {
    for (const k of top.kids.values()) if (!k.dir && /^readme(\.|$)/i.test(k.name)) return k;
    const first = visibleRows(top, new Set()).find((r) => !r.node.dir);
    return first?.node ?? null;
  }

  function packedWords(e: ArchiveEntry): string {
    if (e.packed === null || e.size === null) return '';
    if (e.size === 0) return 'empty';
    if (e.packed === e.size) return 'stored as it is';
    const pct = (e.packed / e.size) * 100;
    return `packed to ${n2(e.packed)} (${pct < 1 ? 'under 1' : Math.round(pct)}%)`;
  }

  function drawHead(): void {
    const { headEl } = s;
    if (!headEl) return;
    headEl.replaceChildren();
    const n = (s.headId ? nodes.get(s.headId) : null) ?? firstShown();
    if (!n) return;
    const where = el('div', 'marxy-arch-ppath');
    const rel = shown(n.path).replace(/\/$/, '');
    const dir = rel.slice(0, rel.lastIndexOf('/') + 1);
    if (dir) {
      const d = el('span', 'marxy-arch-pdir');
      setMarked(d, dir);
      where.append(d);
    }
    const b = el('b', 'marxy-arch-pname');
    setMarked(b, n.dir ? `${n.name}/` : n.name);
    where.append(b);
    headEl.append(where);
    const facts: string[] = [];
    if (n.dir) {
      facts.push('A folder', `${plural(n.files, 'file')}, ${n.short && n.size === 0 ? 'unpacked size not said' : `${sumWords(n.size, n.short)} unpacked`}`);
      if (n.entry?.mtime) facts.push(entryDate(n.entry.mtime));
      else facts.push('named only in the paths of what it holds');
    } else {
      const e = n.entry!;
      const r = readings.readingOf(e);
      facts.push(cap1(r.disagrees ? `${r.label}, not ${r.ext ? `a .${r.ext}` : 'its name'}` : r.label));
      facts.push(e.size === null ? 'its size not said' : plural(e.size, 'byte'));
      const packed = packedWords(e);
      if (packed) facts.push(packed);
      if (e.mtime) facts.push(entryDate(e.mtime));
      const bar = e.encrypted ? null : entryBar(e);
      if (bar) facts.push(bar);
      // Unpacked whole to be shown, the shell checked its size and checksum on the way: a beginning alone says nothing.
      if (s.shownEntry && s.shownEntry.index === e.index && s.shownEntry.whole && e.crc !== null) facts.push('checksum agrees');
    }
    headEl.append(el('div', 'marxy-arch-pfacts', facts.join(' · ')));
    const rec = n.entry ? c.reveal.record(n.entry) : null;
    if (rec) headEl.append(rec);
    for (const care of (n.entry && readings.care().get(n.entry.index)) ?? []) headEl.append(el('div', 'marxy-arch-pwarn', care.sentence));
  }

  function wantPreview(n: ArchiveNode | null, now = false): void {
    if (c.compact) return;
    const target = n ?? firstShown();
    if (target?.dir) return wantFolder(target, now);
    const e = target && !target.dir ? target.entry : null;
    const index = e?.index ?? null;
    const settled = s.coming === null && s.previewTimer === 0;
    if (!settled && s.coming === index) return;
    if (settled && !s.folderShown && (s.shownEntry?.index ?? null) === index && (index === null || s.embed)) return;
    if (s.previewTimer) clearTimeout(s.previewTimer);
    s.previewTimer = 0;
    const gen = ++s.previewGen;
    s.coming = index;
    const go = (): void => {
      s.previewTimer = 0;
      // A fault reaching an entry (the archive changed, the pool let it go) is said in the body, never left unheard.
      showPreview(e, gen).catch((err: unknown) => bodySays(err instanceof Error ? err.message : String(err), gen));
    };
    if (now) go();
    else s.previewTimer = window.setTimeout(go, PREVIEW_PAUSE);
  }

  function bodySays(text: string, gen: number): void {
    if (gen !== s.previewGen || !s.bodyEl) return;
    dropFolder();
    s.embed?.destroy();
    s.embed = null;
    s.shownEntry = null;
    s.coming = null;
    s.slotEl = null;
    s.bodyEl.replaceChildren(el('p', 'marxy-embed-note', text));
    drawHead();
  }

  async function showPreview(e: ArchiveEntry | null, gen: number): Promise<void> {
    if (!s.alive || gen !== s.previewGen) return;
    dropFolder();
    if (!e) {
      s.embed?.destroy();
      s.embed = null;
      s.shownEntry = null;
      s.coming = null;
      s.slotEl = null;
      s.bodyEl?.replaceChildren();
      drawHead();
      return;
    }
    // Encrypted, a link, a method not read: the head's sentence says it, and there is no body.
    if (e.encrypted || e.kind !== 'file' || e.method) return bodySays('', gen);
    const got = await previewPool.bytes(e);
    if (!s.alive || gen !== s.previewGen) return;
    if (typeof got === 'string') return bodySays(got, gen);
    const { bodyEl } = s;
    if (!bodyEl) return;
    const wasSlot = s.slotEl;
    for (const k of [...bodyEl.children]) if (k !== wasSlot) k.remove();
    // Drawn out of sight at the body's size, then shown in the old one's place: never two at once, nor an empty body.
    const slot = el('div', 'marxy-arch-pslot marxy-arch-pslot-coming');
    bodyEl.append(slot);
    const made = await createEmbed({ shell: entryShell(shell), path: got.path, whole: got.whole, sizeSaid: e.size !== null, host: slot, size: 'page', open: () => void c.api.openEntry(e) });
    if (!s.alive || gen !== s.previewGen) {
      made.destroy();
      slot.remove();
      return;
    }
    s.embed?.destroy();
    wasSlot?.remove();
    slot.classList.remove('marxy-arch-pslot-coming');
    s.slotEl = slot;
    s.embed = made;
    s.shownEntry = { index: e.index, whole: got.whole };
    if (c.single && got.whole) {
      s.readSize = got.bytes;
      c.api.drawLedeHere();
    }
    s.coming = null;
    c.innerParts.forget();
    drawHead();
    viewerChanged();
    land();
  }

  function followLink(ev: Event): void {
    const to = (ev as CustomEvent<EmbedLink | undefined>).detail;
    const n = to ? (nodes.get(to.name) ?? nodes.get(`${to.name}/`)) : undefined;
    if (!to || !n) return;
    landing = to.line === undefined || n.dir ? null : { id: idOf(n), line: to.line };
    setTimeout(() => {
      partsGoTo(idOf(n));
      // Shown already (a page's link to a line of its own): there is no preview to wait for.
      if (s.coming === null && s.shownEntry?.index === n.entry?.index) land();
    }, 0);
  }

  function dropFolder(): void {
    s.folderShown?.tiles.destroy();
    s.folderShown?.tiles.el.remove();
    s.folderShown = null;
  }

  /** The body follows a folder as the preview follows a file: once the cursor rests, its files as tiles. */
  function wantFolder(n: ArchiveNode, now: boolean): void {
    const fid = idOf(n);
    if (s.previewTimer === 0 && s.coming === null && s.folderShown?.id === fid) return;
    if (s.previewTimer) clearTimeout(s.previewTimer);
    s.previewTimer = 0;
    const gen = ++s.previewGen;
    s.coming = null;
    const go = (): void => {
      s.previewTimer = 0;
      const { bodyEl } = s;
      if (!s.alive || gen !== s.previewGen || !bodyEl) return;
      s.embed?.destroy();
      s.embed = null;
      s.shownEntry = null;
      s.slotEl = null;
      dropFolder();
      const tiles = folderTiles(c.tileDeps, n);
      bodyEl.replaceChildren(tiles.el);
      s.folderShown = { id: fid, tiles };
      drawHead();
    };
    if (now) go();
    else s.previewTimer = window.setTimeout(go, PREVIEW_PAUSE);
  }

  return { drawHead, wantPreview, dropFolder, followLink };
}
