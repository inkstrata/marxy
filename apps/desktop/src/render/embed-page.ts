// A text entry's page inside another page (`viewers/embed.ts`): what the pane draws for those bytes, by
// the same calls (a reading's page, Markdown through the one allow-list, code through the code parse), then made inert as
// the Line's preview is: a picture is its alt text and a link loses its address, except a link to another entry of the
// archive, which keeps it as a name for the page to follow (`EMBED_LINK`). Text reaches the DOM only as that HTML.
import { parseCode } from '@marxy/core';
import { readingOf } from '@marxy/core/src/reading/index.ts';
import { renderDocumentSafeHtml, renderSafeHtml } from '@marxy/core/src/render/index.ts';
import { markFindings } from './findings.ts';
import { applyAllHighlights } from './highlight.ts';
import { applyInvisibleMarkers } from './invisibles-dom.ts';
import { neutralise, setAs } from './palette-preview.ts';

/** The event a followed link raises on its element, bubbling: `detail` is the `EmbedLink` it names. */
export const EMBED_LINK = 'marxy:arch-link';

/** Another entry of the archive, and the line of it a link cites. */
export interface EmbedLink {
  readonly name: string;
  readonly line?: number;
}

/** Where a link of an entry leads: its address read from the entry's name, null when it leads to no entry. */
export type LeadsTo = (name: string, href: string) => EmbedLink | null;

/** Draws Markdown into `article` with its images inert before they reach the page, and its links into the archive wired. */
function drawMarkdown(article: HTMLElement, name: string, html: string, leadsTo: LeadsTo): void {
  const template = article.ownerDocument.createElement('template');
  // Parsed where nothing loads: an `<img>` parsed into the live document starts its fetch at once.
  template.innerHTML = html;
  const targets = new Map<Element, EmbedLink>();
  for (const a of template.content.querySelectorAll('a')) {
    const to = leadsTo(name, a.getAttribute('href') ?? '');
    if (to) targets.set(a, to);
  }
  neutralise(template.content);
  for (const [a, to] of targets) {
    a.classList.add('marxy-arch-link');
    a.setAttribute('role', 'link');
    a.setAttribute('data-marxy-arch-to', to.name);
    a.setAttribute('title', to.line === undefined ? to.name : `${to.name}:${to.line}`);
  }
  article.replaceChildren(template.content);
  article.addEventListener('click', (e) => {
    const a = e.target instanceof Element ? e.target.closest('.marxy-arch-link') : null;
    const to = a ? targets.get(a) : undefined;
    if (!a || !to) return;
    e.preventDefault();
    a.dispatchEvent(new CustomEvent(EMBED_LINK, { bubbles: true, detail: to }));
  });
}

/** Draws entry `name`'s `bytes` into `article` as the pane reads a file of kind `kind`; resolves once its code is coloured. */
export async function fillEmbedPage(article: HTMLElement, name: string, bytes: Uint8Array, kind: string, leadsTo: LeadsTo): Promise<{ readonly code: boolean }> {
  // A broken data file big enough to be the Lines page has no body here to mount into: it is set as code.
  const found = readingOf(name, bytes, kind);
  const reading = found?.id === 'lines' ? null : found;
  let code = false;
  if (reading) article.innerHTML = reading.html;
  else {
    const how = setAs(name, kind as Parameters<typeof setAs>[1]);
    if (how.as === 'markdown') {
      drawMarkdown(article, name, renderSafeHtml(bytes, { file: name }).html, leadsTo);
      if (kind === 'report') markFindings(article);
    } else {
      code = true;
      article.innerHTML = renderDocumentSafeHtml(parseCode(bytes, { file: name, ...(how.lang === undefined ? {} : { lang: how.lang }) })).html;
    }
  }
  applyInvisibleMarkers(article);
  await applyAllHighlights(article).catch(() => {});
  return { code };
}
