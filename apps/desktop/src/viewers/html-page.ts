// An HTML file (`.html`, `.htm`, `.xhtml`) read: drawn as a page in the same sandbox as a message's HTML part, with no
// scripts (until the reader runs that file's: `run-page.ts`), nothing from the network until the reader asks for its images (the offer and the record are mail's, kept for
// this file in its tab), links shown and not followed, a form shown and never sent, its own inline styles kept. The
// account above the page says exactly what was left out. Read is this page; Source is the code, the store's text, one key
// away, and the only place it is edited.
import { accountBeside } from '../frame/account.ts';
import { goToLink, openLanding } from '../names/go.ts';
import { hasScheme } from '../names/link-target.ts';
import { basename } from '@marxy/core/src/index-model/paths.ts';
import { cleanPage, leftOutLine, type CleanedPage } from '@marxy/core/src/page/clean.ts';
import { adoptRuntimeSheet } from '@marxy/theme/src/loader.ts';
import type { AppShell } from '../app-types.ts';
import { appHandle } from '../commands/app-handle.ts';
import { openWebLink } from '../commands/web-link.ts';
import { el } from '../frame/dom.ts';
import type { CardDef } from '../frame/cards/types.ts';
import { notify } from '../notices/index.ts';
import type { KitContext } from '../kits/context.ts';
import type { ViewedFile } from './file.ts';
import { cleanedDocument, linksCard } from './mail.ts';
import css from './mail.css?inline';
import { createPagePlace } from './page-place.ts';
import { createRemoteImages } from './remote-images.ts';
import { consolePanel } from './run-console-panel.ts';
import { createPageRunner, type PageRunner, type RunTrust } from './run-page.ts';
import { createSandboxFrame, type SandboxFrame } from './sandbox.ts';
import { nextViewerId, viewerChanged } from './signal.ts';
import { tabState } from './tab-state.ts';
import type { PaneViewer, ViewerMemory, ViewMode } from './types.ts';

const enc = new TextEncoder();
const dec = new TextDecoder();

export interface PageOptions {
  readonly shell: AppShell;
  readonly file: ViewedFile;
  readonly text: () => Uint8Array;
  /** The pane the page is shown in: its tab keeps the images the reader loaded. */
  readonly paneHost?: HTMLElement;
  /** Where the reader's place in the page is kept across launches (positions.json). */
  readonly remember?: ViewerMemory;
  /** What the reader allowed each file; unset for a page held in memory, whose scripts are never run. */
  readonly trust?: RunTrust;
  /** What a page of the app's own is given: the Side, for a running page's console. Without it the page offers none. */
  readonly kit?: KitContext;
}

export function createPageViewer(o: PageOptions): PaneViewer {
  adoptRuntimeSheet(document, 'marxy-mail-style', css);
  const { shell, file } = o;
  const path = file.path;
  const id = nextViewerId();
  const stateHost = o.paneHost ?? document.createElement('div');
  let host: HTMLElement | null = null;
  let frame: SandboxFrame | null = null;
  let cleaned: CleanedPage | null = null;
  let gone = false;
  const place = createPagePlace(o.remember, () => o.text().length);
  /** The page was just shown in a host: its kept place is put back, which a redraw of the same page does not do. */
  let fresh = false;
  const page = (): CleanedPage => (cleaned ??= cleanPage(dec.decode(o.text())));
  const pane = (): HTMLElement | undefined => host?.closest<HTMLElement>('section.marxy-pane') ?? o.paneHost;
  const remote = createRemoteImages({
    shell,
    path,
    state: () => tabState(stateHost, path),
    page,
    pane,
    noun: 'page',
    redraw: () => {
      draw();
      viewerChanged();
    },
    gone: () => gone,
    shown: () => host !== null || frame !== null,
  });

  const hasScripts = (): boolean => page().left.scripts + page().left.handlers + page().left.scriptLinks > 0;
  let runner: PageRunner | null = null;
  /** What runs the page's scripts, made when it first has some. */
  function ownScripts(): PageRunner | null {
    if (!o.trust || !hasScripts()) return null;
    return (runner ??= createPageRunner({
      shell,
      trust: o.trust,
      path,
      text: o.text,
      label: () => page().title || basename(path),
      pane,
      openConsole: o.kit && ((c) => void o.kit!.side.show('page-console', consolePanel(c, page().title || basename(path)))),
      redraw: () => {
        if (gone) return;
        draw();
        viewerChanged();
      },
    }));
  }
  const runs = (): boolean => hasScripts() && runner?.on() === true;

  /** Its code: Source, in the pane showing the page, with the keys in the editor as the Source button leaves them. */
  async function toCode(): Promise<void> {
    const at = host;
    const shown = at ? appHandle()?.panes().panes.find((p) => p.host.contains(at)) : undefined;
    if (!shown) return;
    await shown.view.setMode('source');
    shown.view.focusSource();
  }

  function openLink(href: string, row: HTMLElement): void {
    if (/^(?:https?|mailto):/i.test(href)) {
      void openWebLink(shell, href, pane());
      return;
    }
    if (hasScheme(href) || href.startsWith('#') || href === '') {
      notify({ kind: 'refused', text: `${href || 'That link'} is not an address the app opens · nothing was opened.` });
      return;
    }
    // A relative link: the Markdown page's rule decides where it leads, and whether it may be followed at all.
    const handle = appHandle();
    if (handle) void goToLink(handle.names, path, href, { at: row, open: (to) => openLanding(handle, to) });
  }

  function codeButton(): HTMLButtonElement {
    const b = el('button', 'marxy-linkish', 'Its code, in Source');
    b.type = 'button';
    b.addEventListener('click', () => void toCode());
    return b;
  }

  function draw(): void {
    if (!host) return;
    const scroller = host.querySelector<HTMLElement>('.marxy-htmlpage');
    const top = scroller?.scrollTop ?? 0;
    const c = page();
    const wrap = el('div', 'marxy-htmlpage');
    const col = el('div', 'marxy-htmlpage-col');
    const line = el('p', 'marxy-htmlpage-line', 'A web page, in a sandbox.');
    line.append(' ', codeButton());
    const paper = el('div', 'marxy-mail-paper');
    frame?.destroy();
    const scripts = ownScripts();
    if (scripts?.on()) {
      // The page scrolls by itself, in all the room there is: how long it is cannot be asked of it.
      frame = null;
      wrap.dataset.marxyRuns = '';
      line.firstChild!.textContent = 'A web page, running.';
      paper.append(scripts.frame());
      col.append(line, scripts.bar(), paper);
      wrap.append(col);
      host.replaceChildren(wrap);
      return;
    }
    frame = createSandboxFrame({
      label: c.title || basename(path),
      onLink: (href) => notify({ kind: 'info', transient: true, text: `${href}: links are not followed inside the page. The Links panel opens one.` }),
    });
    paper.append(frame.el);
    frame.draw(c, remote.loaded());
    const account = [
      `In the sandbox: ${leftOutLine(c.left)}.`,
      shell.can.fetchImages ? 'Images from the network are loaded only when you ask, for this page until its tab closes; nothing is remembered.' : 'Images from the network are not loaded.',
      `Links in the page are shown but never followed when clicked. The Links panel lists them: a link to a file beside this one opens here, and a web address ${shell.can.openLinks ? 'opens in your browser' : 'can be copied'}.`,
      'The page is drawn with its own styles, on its own background. Source has its code, and is where it is edited.',
    ];
    col.append(accountBeside(line, account));
    if (scripts) col.append(scripts.bar());
    const bar = remote.bar();
    if (bar) col.append(bar);
    col.append(paper);
    wrap.append(col);
    host.replaceChildren(wrap);
    wrap.scrollTop = top;
    place.watch(wrap, fresh);
    fresh = false;
  }

  let whyOpen = false;
  const reading: CardDef = {
    id: 'reading',
    title: () => 'Reading',
    relevant: () => true,
    render(body) {
      const line = el('p', 'marxy-card-line');
      const running = runs();
      line.append('Shown as ', el('b', '', running ? 'a page, running' : 'a page, sandboxed'));
      const from = el('p', 'marxy-card-note');
      const why = el('button', 'marxy-linkish', whyOpen ? 'hide why' : 'why?');
      why.type = 'button';
      const list = el('ul', 'marxy-reasons');
      list.append(el('li', '', running
        ? 'The name ends in .html: read as the page it makes, running its own scripts as you allowed, nothing from the network.'
        : 'The name ends in .html: read as the page it makes, drawn in a sandbox, no scripts, nothing from the network.'));
      list.hidden = !whyOpen;
      why.addEventListener('click', () => {
        whyOpen = !whyOpen;
        list.hidden = !whyOpen;
        why.textContent = whyOpen ? 'hide why' : 'why?';
      });
      from.append('by its name · ', why);
      const tiers = el('ol', 'marxy-tiers');
      for (const [name, words, here] of [[running ? 'A page, running' : 'A page, sandboxed', `${running ? 'its own scripts' : 'no scripts'}, nothing from the network: Read`, true], ['Its code', 'coloured, as written: Source, where it is edited', false]] as const) {
        const li = el('li');
        li.toggleAttribute('data-marxy-here', here);
        li.append(el('b', '', name), el('span', '', words));
        tiers.append(li);
      }
      body.append(line, from, list, tiers, codeButton());
    },
  };
  const links = linksCard({ links: () => page().links, open: openLink, opens: () => shell.can.openLinks });

  return {
    path,
    kind: 'page',
    group: 'page',
    binary: false,
    owns: (m) => m === 'rendered',
    show(_m, into) {
      host = into;
      into.setAttribute('data-marxy-viewer', 'page');
      fresh = true;
      draw();
    },
    hide() {
      host = null;
      runner?.rest();
    },
    refresh() {
      cleaned = null;
      // A page that runs is started again by its runner, once the text is still, and never for a save of the same text.
      if (runs()) runner!.again();
      else if (host) draw();
      viewerChanged();
    },
    cards: (m: ViewMode) => (m === 'source' ? {} : { reading, links }),
    passing: () => [],
    headSay: () => null,
    key: () => false,
    panelKey: () => `${id}:${page().links.length}:${remote.loaded() ? 'on' : 'off'}:${runs()}:${shell.can.openLinks}`,
    exports: (m) =>
      m === 'rendered'
        ? [
            {
              id: 'page',
              name: 'The page, cleaned',
              sub: 'no scripts, nothing from the network',
              extension: 'html',
              async build() {
                const doc = cleanedDocument(page(), page().title || basename(path));
                return { bytes: enc.encode(doc), preview: doc };
              },
            },
          ]
        : [],
    destroy() {
      gone = true;
      place.destroy();
      runner?.destroy();
      frame?.destroy();
      frame = null;
      host = null;
    },
  };
}
