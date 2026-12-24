// Clip: take text out. The forms copy the selection, else the whole file, from its bytes; this section and this file
// copy what they say. Nothing here writes to the document.
import { byteToUtf16 } from '@marxy/core';
import { COPY_TARGETS } from '@marxy/core';
import { runTransform } from '@marxy/core/src/transforms/registry.ts';
import { writeCopy } from '../../commands/copy-write.ts';
import { asTyped } from '../../commands/edits.ts';
import type { DocumentSnapshot } from '../../document/store.ts';
import { isUntitled } from '../../document/untitled.ts';
import { buildAppContext } from '../../selection/bind.ts';
import { chordText, commandChordText } from '../branch-info.ts';
import { el, plural, section } from '../dom.ts';
import type { BranchContext } from '../../left/host-branch.ts';
import { currentRow, outlineModelFor, type HeadingRow } from '../model/outline.ts';
import { countWords } from '../model/facts.ts';
import { runCommand } from './run.ts';

function row(title: string, sub: string, run: () => void, opts?: { chord?: string; disabled?: boolean }): HTMLButtonElement {
  const b = el('button', 'marxy-ditem');
  b.type = 'button';
  b.append(el('span', 'marxy-ditem-name', title));
  if (opts?.chord) b.append(el('span', 'marxy-ditem-sub', chordText(opts.chord)));
  else if (sub) b.append(el('span', 'marxy-ditem-sub', sub));
  b.disabled = opts?.disabled === true;
  b.addEventListener('click', run);
  return b;
}

export function mount(body: HTMLElement, ctx: BranchContext): () => void {
  const { handle } = ctx;
  /** The rows that copy the selection in a form: their menu's head names the form. */
  let formats = new WeakSet<HTMLElement>();

  /** The section the reading line is in, as a byte range of the file. */
  const sectionHere = (snap: DocumentSnapshot): { heading: HeadingRow; text: string } | null => {
    const rows = outlineModelFor(snap.ast, snap.buffer).rows.filter((r): r is HeadingRow => r.kind === 'heading');
    const at = currentRow(rows, handle.panes().focused.view.position().byteOffset);
    const heading = rows[at];
    if (!heading) return null;
    const text = snap.buffer.text.slice(byteToUtf16(snap.buffer, heading.start), byteToUtf16(snap.buffer, heading.end));
    return { heading, text };
  };

  function draw(): void {
    body.replaceChildren();
    formats = new WeakSet();
    const pane = handle.panes().focused;
    const store = pane.content.store();
    if (!store) {
      body.append(el('p', 'marxy-dnote', 'Open a file to take text out of it.'));
      return;
    }
    const selection = handle.selection.state().selection;
    const source = pane.view.mode === 'source';
    const what = section(selection.kind === 'none' ? 'The whole file' : 'The selection', source ? 'as Source holds it' : 'from its bytes');
    what.root.append(el('p', 'marxy-dnote', selection.kind === 'none' ? 'Nothing is selected, so a form copies the whole file. Select text or a block first to copy just that.' : 'A form copies the selection.'));
    for (const target of COPY_TARGETS) {
      const b = row(target.name, '', () => void runCommand(handle, `copy-as.${target.id}`));
      formats.add(b);
      what.root.append(b);
    }
    what.root.append(el('p', 'marxy-dnote', `${commandChordText(ctx.handle.keymap(), 'copy-as.menu')} opens these forms at the pointer.`));
    body.append(what.root);

    /** A copy of the document as the reader has it at the press, typed Source included. */
    const copy = (from: (snap: DocumentSnapshot) => { readonly text: string; readonly said: string } | null) => (): void =>
      void asTyped(store).then((snap) => {
        const got = from(snap);
        if (got) void writeCopy(buildAppContext(handle), { text: got.text }, got.said);
      });
    const here = store.parsed() ? sectionHere(store.snapshot()) : null;
    if (here) {
      const words = countWords(here.text, { markdown: true });
      const sec = section('This section', `§ ${here.heading.text}`);
      sec.root.append(
        row('Copy it as Markdown', plural(words, 'word'), copy((snap) => {
          const now = sectionHere(snap);
          return now && { text: now.text, said: `Copied § ${now.heading.text}` };
        })),
        row('Copy its code blocks', '', copy((snap) => {
          const now = sectionHere(snap);
          if (!now) return null;
          const code = runTransform('extract-code-blocks', now.text);
          return { text: code, said: code.trim() === '' ? 'This section has no code blocks' : `Copied the code of § ${now.heading.text}` };
        })),
        row('Copy its links', '', copy((snap) => {
          const now = sectionHere(snap);
          return now && { text: runTransform('extract-links', now.text), said: 'Copied its links' };
        })),
      );
      body.append(sec.root);
    }

    const path = pane.path() ?? '';
    const file = section('This file');
    // Typing since the drawer last folded has no count yet: the copy takes it, the label says so.
    const size = pane.view.sourceHasUnfoldedEdits() ? 'with what is typed' : plural(store.snapshot().buffer.bytes.length, 'byte');
    file.root.append(
      row('Copy the text as written', size, copy((snap) => ({ text: snap.buffer.text, said: 'Copied the file as written' }))),
      row('Copy its path', '', () => void writeCopy(buildAppContext(handle), { text: path }, 'Copied its path'), { disabled: isUntitled(path) }),
      row('Copy its folder', '', () => void writeCopy(buildAppContext(handle), { text: path.slice(0, path.lastIndexOf('/')) }, 'Copied its folder'), { disabled: isUntitled(path) }),
    );
    body.append(file.root);
  }

  ctx.foot.textContent = 'Each copy is made from the file’s own bytes; the file is never changed.';
  ctx.onPage(draw);
  // The selection has no event of its own: a press or a key in a pane may have changed it.
  let queued = false;
  const later = (): void => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      draw();
    });
  };
  const main = document.getElementById('marxy-main');
  main?.addEventListener('pointerup', later);
  main?.addEventListener('keyup', later);
  // A row, right-clicked: its one verb, Copy, as a press on it does. A row that cannot copy now opens nothing.
  const offMenu = handle.contextMenus().provideMenu(body, ({ target }) => {
    const b = target.closest<HTMLButtonElement>('button.marxy-ditem');
    if (!b || !body.contains(b)) return undefined;
    if (b.disabled) return null;
    const name = b.querySelector('.marxy-ditem-name')?.textContent ?? '';
    return { label: formats.has(b) ? `Copy as ${name}` : name, rows: [{ command: null, title: 'Copy', key: 'clip.copy', run: () => b.click() }] };
  });
  draw();
  // Opened over typed Source: folded once, so the byte count and the section are of what the editor holds.
  const shown = handle.panes().focused;
  const held = shown.content.store();
  if (held && shown.view.mode === 'source' && shown.view.sourceHasUnfoldedEdits()) void asTyped(held).then(() => body.isConnected && draw());
  return () => {
    offMenu();
    main?.removeEventListener('pointerup', later);
    main?.removeEventListener('keyup', later);
  };
}
