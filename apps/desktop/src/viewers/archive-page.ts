// An archive's page itself: its elements made and laid out, drawn again as the mode, the floor, the entries' form or the
// readings change.
import { accountBeside } from '../frame/account.ts';
import { basename } from '@marxy/core/src/index-model/paths.ts';
import { el } from '../frame/dom.ts';
import { fileCardElement } from './card.ts';
import { EMBED_LINK } from './embed.ts';
import { createSheet, type EntriesAs } from './archive-sheet.ts';
import { drawLede } from './archive-lede.ts';
import { filterWords } from './archive-filter.ts';
import { viewerChanged } from './signal.ts';
import { n2, READ_ALL_UNDER, ROW_H, type ArchiveCtx } from './archive-state.ts';

export interface PageApi {
  draw(): void;
  drawLedeHere(): void;
  /** Readings came: what the rows, the cells and the head say is set in place, so nothing under the pointer is replaced. */
  refreshAll(): void;
  setAs(as: EntriesAs): void;
  setCard(on: boolean): void;
}

export function createPage(c: ArchiveCtx): PageApi {
  const { s, state, listing, readings, pictures, nodes, single, compact, path } = c;

  function drawLedeHere(): void {
    if (s.ledeEl) drawLede(s.ledeEl, { listing, lede: c.lede, sums: c.sums, said: c.said, single, readSize: s.readSize, care: readings.care(), filterWords: filterWords(c) });
  }

  function refreshAll(): void {
    if (s.filter?.terms.some((t) => t.by === 'reading') && c.api.computeMatches()) c.api.filterChanged(false);
    if (!s.host || s.mode !== 'rendered' || state.asCard || !s.page) return;
    drawLedeHere();
    for (const [rid, row] of s.drawnRows) {
      const n = nodes.get(rid);
      // scale: only the drawn rows (the window), each queried inside itself
      const reads = row.querySelector('.marxy-arch-reads');
      if (!n || !reads) continue;
      const words = c.api.rowWords(n);
      reads.textContent = words.text;
      reads.classList.toggle('marxy-arch-warn', words.warn);
    }
    s.sheet?.refresh();
    s.cells.forEach((cell, i) => {
      const e = cell.kind === 'file' ? listing.entries[cell.index!] : undefined;
      if (!e) return;
      s.cellEls[i]?.classList.toggle('marxy-arch-cell-warn', !e.encrypted && readings.care().has(e.index));
      if (readings.readingOf(e).picture) pictures.want(e.index);
    });
    c.api.drawHead();
    viewerChanged();
  }

  function archivePage(): HTMLElement {
    const p = el('div', compact ? 'marxy-archpage marxy-archpage-compact' : 'marxy-archpage');
    p.tabIndex = -1;
    s.page = p;
    c.api.dropFolder();
    s.ledeEl = el('p', 'marxy-arch-lede');
    // The lede is the page's caption; an entry read below (a gzip's one file) carries no account of its own, so this is
    // the page's only one.
    p.append(
      accountBeside(s.ledeEl, [
        'Nothing is unpacked to disk. An entry opens read-only, held in memory, in a tab of its own.',
        'A link inside the archive is never followed, and an encrypted entry is not read: Marxy does not ask for passwords.',
      ]),
    );
    if (listing.note) p.append(el('p', 'marxy-arch-note', listing.note));
    if (listing.truncated) p.append(el('p', 'marxy-arch-note', listing.truncated));
    if (listing.skipped > 0) {
      p.append(el('p', 'marxy-arch-note', `${n2(listing.skipped)} ${listing.skipped === 1 ? 'entry is' : 'entries are'} not listed: a name past 1,024 characters or 64 folders deep, or one with nothing left once made safe.`));
    }
    drawLedeHere();
    if (listing.entries.length === 0) {
      s.planEl = s.underEl = s.listEl = s.rowsEl = s.headEl = s.bodyEl = null;
      return p;
    }
    if (single) {
      s.planEl = s.underEl = s.listEl = s.rowsEl = s.headEl = null;
      const one = el('div', 'marxy-arch-preview marxy-arch-one');
      const body = (s.bodyEl = el('div', 'marxy-arch-pbody'));
      body.addEventListener(EMBED_LINK, c.api.followLink);
      if (s.slotEl) body.append(s.slotEl);
      one.append(body);
      const strip = c.reveal.strip();
      if (strip) p.append(strip);
      p.append(one);
      return p;
    }
    const planEl = (s.planEl = el('div', 'marxy-arch-plan'));
    planEl.setAttribute('role', 'img');
    planEl.setAttribute('aria-label', `The contents of ${basename(path)} to scale`);
    // Folders, links and empty files alone have nothing to draw to scale: no empty plan, and no words about one.
    const scaled = listing.entries.some((e) => e.kind === 'file' && ((e.size ?? 0) > 0 || (e.packed ?? 0) > 0));
    const underEl = (s.underEl = el('div', 'marxy-arch-under'));
    const body = el('div', 'marxy-arch-body');
    const entries = el('div', 'marxy-arch-entries');
    const cols = el('div', 'marxy-arch-cols');
    cols.setAttribute('aria-hidden', 'true');
    cols.append(el('span', '', 'Name'), el('span', '', 'Reads as'), el('span', 'marxy-arch-sz', 'Size'), ...c.reveal.cols());
    const listEl = (s.listEl = el('div', 'marxy-atree'));
    listEl.setAttribute('role', 'treegrid');
    listEl.setAttribute('aria-label', `The entries of ${basename(path)}`);
    const rowsEl = (s.rowsEl = el('div', 'marxy-arch-rows'));
    listEl.append(rowsEl);
    listEl.addEventListener('scroll', () => {
      if (s.frame) return;
      s.frame = requestAnimationFrame(() => {
        s.frame = 0;
        c.api.drawWindow();
      });
    });
    s.sheet?.destroy();
    s.sheet = null;
    // A compact page (an archive previewed inside another) is always a list: tiles inside a preview's tile are too small.
    if (compact) {
      entries.append(cols, listEl);
      s.headEl = s.bodyEl = null;
      body.append(entries);
      if (scaled) p.append(planEl);
      p.append(underEl, body);
      c.api.computeRows();
      rowsEl.style.height = `${s.rows.length * ROW_H}px`;
      return p;
    }
    if (state.as === 'sheet') {
      s.listEl = s.rowsEl = null;
      s.sheet = createSheet({
        ...c.tileDeps,
        top: c.top,
        rows: () => s.rows,
        parentOf: (k) => c.parentOf.get(k) ?? null,
        isFolded: (k) => state.folded.has(k.path),
        toggle: (k) => c.api.toggle(k),
        shown: c.shown,
        matching: (k) => (s.matched ? (s.holding.get(k) ?? 0) : null),
      });
      entries.append(s.sheet.el);
    } else entries.append(cols, listEl);
    const preview = el('aside', 'marxy-arch-preview');
    preview.setAttribute('aria-label', 'The entry under the cursor');
    const headEl = (s.headEl = el('header', 'marxy-arch-phead'));
    const bodyEl = (s.bodyEl = el('div', 'marxy-arch-pbody'));
    bodyEl.addEventListener(EMBED_LINK, c.api.followLink);
    if (s.slotEl) bodyEl.append(s.slotEl);
    preview.append(headEl, bodyEl);
    body.append(entries, preview);
    if (scaled) p.append(planEl);
    p.append(underEl, body);
    const strip = c.reveal.strip();
    if (strip) underEl.after(strip);
    p.classList.toggle(c.reveal.pageClass, c.reveal.switch.on());
    c.api.computeRows();
    if (s.rowsEl) s.rowsEl.style.height = `${s.rows.length * ROW_H}px`;
    c.api.drawHead();
    return p;
  }

  /** Laid out once the page is in the document: the plan needs its box, the window its height. */
  function settle(): void {
    if (s.page && s.bodyEl && !s.embed) c.api.wantPreview(s.headId ? (nodes.get(s.headId) ?? null) : null, true);
    const { planEl } = s;
    if (!s.page || !planEl) return;
    s.observer?.disconnect();
    let lastW = -1;
    let lastH = -1;
    s.observer = new ResizeObserver(() => {
      if (s.planEl && (s.planEl.clientWidth !== lastW || s.planEl.clientHeight !== lastH)) {
        lastW = s.planEl.clientWidth;
        lastH = s.planEl.clientHeight;
        c.api.drawPlan();
      }
      c.api.drawWindow();
    });
    s.observer.observe(planEl);
    if (s.listEl) s.observer.observe(s.listEl);
    if (s.scrollBack !== null && s.listEl) s.listEl.scrollTop = s.scrollBack;
    s.sheet?.settle(s.scrollBack);
    s.scrollBack = null;
    c.api.drawPlan();
    c.api.drawWindow(true);
    if (listing.entries.filter((e) => e.kind === 'file').length <= READ_ALL_UNDER) readings.want(listing.entries.map((e) => e.index));
  }

  function cardPage(): HTMLElement {
    const p = el('div', 'marxy-fcpage');
    const side = el('div', 'marxy-fchex');
    const view = c.ensureHex();
    side.append(view.el);
    p.append(fileCardElement({ shell: c.shell, file: c.file, back: { words: 'Show the archive’s page', run: () => setCard(false) } }, c.pane), side);
    requestAnimationFrame(() => view.draw());
    return p;
  }

  function setCard(on: boolean): void {
    state.asCard = on;
    draw();
    viewerChanged();
  }

  function setAs(as: EntriesAs): void {
    if (state.as === as) return;
    state.as = as;
    s.sheet?.destroy();
    s.sheet = null;
    s.listEl = null;
    s.scrollBack = null;
    draw();
    viewerChanged();
  }

  function draw(): void {
    const { host } = s;
    if (!host) return;
    const top0 = s.scrollBack ?? s.listEl?.scrollTop ?? s.sheet?.el.scrollTop ?? null;
    s.observer?.disconnect();
    s.page = null;
    s.sheet?.destroy();
    s.sheet = null;
    if (s.mode === 'source') {
      const view = c.ensureHex();
      const p = el('div', 'marxy-hexpage');
      p.append(view.el);
      host.replaceChildren(p);
      requestAnimationFrame(() => view.draw());
      return;
    }
    if (state.asCard) {
      host.replaceChildren(cardPage());
      return;
    }
    s.scrollBack = top0;
    host.replaceChildren(archivePage());
    settle();
  }

  return { draw, drawLedeHere, refreshAll, setAs, setCard };
}
