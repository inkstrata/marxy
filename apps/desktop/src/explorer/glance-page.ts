// The glance's own page (`marxy:glance:<path>`), for what is not drawn as a document: a file kept online (the word and *Fetch*),
// bytes that are not text (the card), a refused address. A text file is the Side's own document, opened with the `glance` option
// (document/open-glance.ts), and never comes here from the explorer. Of the page: one file read beside the explorer, in the Side, and nothing else. Its head holds the
// file's name and the facts as one line, and "first 2 MB" when the file is longer than what was read. Below it: the text as
// it is, read-only; or, for a file kept online, a word that it is not here and *Fetch*, which opens it the ordinary way; or,
// for bytes that are not text, the file card's facts with *Open in default app* (the click is the asking). The file is read
// on rest (`files.rest`: a file directly in a folder the reader went into, at most 2 MB, never one kept online), so nothing is
// marked opened and nothing can be typed. An address that names no plain absolute path is refused here, before the shell.
import { basename, dirname } from '@marxy/core/src/index-model/paths.ts';

import { el, factRow } from '../frame/dom.ts';
import { modifiedWords } from '../frame/model/metadata.ts';
import type { KitContext } from '../kits/context.ts';
import type { AppPageHandle } from '../viewers/app-pages.ts';
import { viewerChanged } from '../viewers/signal.ts';
import { isProgram } from '../viewers/file.ts';
import { cardBytes, cardKind, CUT_WORDS, GLANCE_MAX, glanceBody } from './glance-model.ts';
import { readAsWords } from '../frame/model/places.ts';
import { isPlainAbsolute } from './model.ts';
import { glanceSubject } from './subject.ts';
import { noReadingFor, sizeWords } from '@marxy/core';

/** The text drawn at a time, and how near the end of what is drawn the next chunk is added. */
const CHUNK = 64 * 1024;
const NEAR_END = 1500;

/** A file's size and time as the shell's stat gives them; null when it would not. */
type Stat = { readonly size: number; readonly mtimeMs: number } | null;

export async function mountGlance(column: HTMLElement, kit: KitContext, subject: string | null): Promise<AppPageHandle> {
  column.replaceChildren();
  const root = el('div', 'marxy-gl');
  const head = el('div', 'marxy-gl-head');
  const name = el('h2', 'marxy-gl-name');
  const line = el('span', 'marxy-gl-line');
  const mark = el('span', 'marxy-gl-cut');
  mark.hidden = true;
  head.append(name, line, mark);
  const body = el('div', 'marxy-gl-body');
  body.tabIndex = 0;
  root.append(head, body);
  column.append(root);
  const state = (s: string): void => root.setAttribute('data-marxy-glance', s);
  const say = (text: string, why?: string): void => {
    body.replaceChildren(el('p', 'marxy-gl-say', text));
    if (why) body.append(el('p', 'marxy-gl-why', why));
  };

  const path = subject;
  if (path === null || !isPlainAbsolute(path)) {
    name.textContent = path ? basename(path) || path : 'No file';
    state('refused');
    say('This is not a file the glance can read', 'It reads a file directly in a folder you went into, named by its full path.');
    return { destroy: () => undefined, subject: () => glanceSubject(path ?? '', [], 'not a file the glance can read') };
  }
  const file: string = path;
  name.textContent = basename(file) || file;
  name.title = file;
  const about = kit.glance.about(file);
  if (about) line.textContent = about.line;
  const read = new AbortController();
  let destroyed = false;
  // What Metadata is told: the facts the listing and the stat gave, and how much of the file is drawn. No second read.
  let account: { stat: Stat; shown: string } = { stat: null, shown: 'being read' };
  const told = (stat: Stat, shown: string): void => {
    account = { stat, shown };
    viewerChanged();
  };

  const online = (): void => {
    state('online');
    say('Kept online', 'This file is not on this computer, so it is not read here. Fetching it opens it the ordinary way, which downloads it.');
    const fetch = el('button', 'marxy-btn', 'Fetch');
    fetch.type = 'button';
    fetch.setAttribute('data-marxy-primary', '');
    fetch.addEventListener('click', () => {
      void kit.glance.close().then(() => kit.open(file));
    });
    body.append(el('div', 'marxy-gl-acts'));
    body.lastElementChild!.append(fetch);
  };

  const card = (stat: Stat, headBytes: Uint8Array): void => {
    state('card');
    const box = el('div', 'marxy-gl-card');
    box.append(factRow('Kind', cardKind(file, headBytes)));
    box.append(factRow('Where', dirname(file)));
    if (stat) box.append(factRow('Size', sizeWords(stat.size)), factRow('Changed', modifiedWords(stat.mtimeMs)));
    box.append(factRow('First bytes', cardBytes(headBytes)));
    const acts = el('div', 'marxy-gl-acts');
    const open = el('button', 'marxy-btn', 'Open in default app');
    open.type = 'button';
    open.setAttribute('data-marxy-primary', '');
    open.disabled = isProgram(file);
    open.title = open.disabled ? 'A program: Marxy does not start programs. Show it in its folder instead.' : 'Opens it in the program the system uses for this kind of file';
    open.addEventListener('click', () => void kit.glance.handOver(file, 'open'));
    const reveal = el('button', 'marxy-btn', 'Show in folder');
    reveal.type = 'button';
    reveal.addEventListener('click', () => void kit.glance.handOver(file, 'reveal'));
    if (kit.glance.canHandOver('open')) acts.append(open);
    if (kit.glance.canHandOver('reveal')) acts.append(reveal);
    body.replaceChildren(el('p', 'marxy-gl-say', noReadingFor('this file')), box);
    if (acts.childElementCount > 0) body.append(acts);
  };

  state('reading');
  const handle = (): AppPageHandle => ({
    destroy() {
      destroyed = true;
      read.abort();
    },
    subject: () => {
      const facts = [{ label: 'Kind', value: readAsWords(file).words }, { label: 'Where', value: dirname(file) }];
      if (account.stat) facts.push({ label: 'Size', value: sizeWords(account.stat.size) }, { label: 'Changed', value: modifiedWords(account.stat.mtimeMs) });
      else if (about?.line) facts.push({ label: 'Facts', value: about.line });
      facts.push({ label: 'Shown', value: account.shown });
      return glanceSubject(file, facts, 'the glance’s own account: plain text, read-only');
    },
  });
  if (about?.onlineOnly) {
    online();
    account = { stat: null, shown: 'nothing: kept online, not read here' };
    return handle();
  }
  say('Reading…');

  /** The file's bytes are in: text, or the card for bytes that are not. */
  const shownFrom = (bytes: Uint8Array, stat: Stat): void => {
    const shown = glanceBody(file, bytes, stat?.size ?? null);
    if (shown.kind === 'card') {
      card(stat, shown.head);
      told(stat, 'nothing as text: not text, so the file card is shown');
      return;
    }
    state('text');
    mark.hidden = !shown.cut;
    mark.textContent = shown.cut ? CUT_WORDS : '';
    mark.title = 'A long file is drawn as it is scrolled: select all copies only what is drawn';
    told(stat, shown.cut ? `${CUT_WORDS}, as plain text` : 'the whole file, as plain text');
    if (shown.text === '') {
      say('Empty');
      return;
    }
    const pre = el('pre', 'marxy-gl-text');
    body.replaceChildren(pre);
    drawInChunks(pre, shown.text);
  };

  /** The text goes into `pre` a chunk at a time, the next as the reader nears the end: 2 MB laid out at once holds the page for a second. */
  const drawInChunks = (pre: HTMLElement, text: string): void => {
    let at = 0;
    const next = (): void => {
      if (at >= text.length) return;
      // At most CHUNK characters, ending at a line break when one is near, else wherever (a minified file has none) but never
      // between the halves of a surrogate pair.
      const limit = Math.min(text.length, at + CHUNK);
      const nl = text.lastIndexOf('\n', limit - 1);
      let end = nl >= at + CHUNK / 2 && limit < text.length ? nl + 1 : limit;
      if (end < text.length && /[\uD800-\uDBFF]/.test(text[end - 1]!)) end--;
      pre.append(text.slice(at, end));
      at = end;
    };
    next();
    body.addEventListener('scroll', () => {
      // One chunk a scroll event: a chunk is many screens, and the next event comes with the next movement.
      if (at < text.length && body.scrollTop + body.clientHeight >= body.scrollHeight - NEAR_END) next();
    }, { signal: read.signal });
  };

  const failed = (e: unknown): void => {
    const code = (e as { code?: unknown } | null)?.code;
    if (code === 'online-only') {
      online();
      told(null, 'nothing: kept online, not read here');
    } else if (code === 'permission') {
      state('denied');
      say('No access', e instanceof Error ? e.message : undefined);
      told(null, 'nothing: no access');
    } else {
      state('failed');
      say('Could not be read', e instanceof Error ? e.message : String(e));
      told(null, 'nothing: it could not be read');
    }
  };

  void kit.files
    .stat(file)
    .catch(() => null)
    .then((stat) => {
      if (destroyed) return undefined;
      if (!about) line.textContent = stat ? [sizeWords(stat.size), stat.mtimeMs ? modifiedWords(stat.mtimeMs) : ''].filter(Boolean).join(' · ') : '';
      return kit.files.rest(file, GLANCE_MAX, read.signal).then(
        (bytes) => {
          if (!destroyed && !read.signal.aborted) shownFrom(bytes, stat);
        },
        (e: unknown) => {
          if (!destroyed && !read.signal.aborted) failed(e);
        },
      );
    });

  return handle();
}
