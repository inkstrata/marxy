// The names on a page that lead somewhere are marked, and only those: each is asked about when it comes near the screen, at
// idle, of the index held in memory (leads-to.ts) and never of the disk. A name that leads to one place or to several can be
// followed as a link is, by a click or from the keyboard (selection/view.ts); one that leads nowhere is left as the text it
// is. The mark is attributes on an element that is there already (written.ts), so nothing on the page moves. What was asked
// goes stale with the index, so a changed index has the names near the screen asked again.
import { basename, fileTypeOf } from '@marxy/core';
import { runSliced } from '../scheduler/index.ts';
import { whenIdle } from '../startup/idle-work.ts';
import { fromOf, type Names } from './follow.ts';
import { leadsTo, readName, whereOf, type FilesHere, type Lead, type WrittenName } from './leads-to.ts';
import { NAME } from './written.ts';

/** A name that is known to lead somewhere. */
export const LEADS = `[${NAME}="one"], [${NAME}="several"]`;

/**
 * Whether the reader can ask where `el` leads: a name that is marked, or one that leads nowhere and yet is plainly a file's
 * (it has a slash, or an ending Marxy knows), which is told so when asked.
 */
export function canAsk(el: Element): boolean {
  if (el.matches(LEADS)) return true;
  const path = readName(el.textContent ?? '')?.path ?? '';
  return el.hasAttribute(NAME) && (/[\\/]/.test(path) || fileTypeOf(path) !== undefined);
}

/** What is watched: the block or the row a name is in, a page of names having far fewer of those. */
const UNIT = 'p, li, tr, dt, dd, h1, h2, h3, h4, h5, h6';

/** How long names that come near are gathered: marks written a paragraph at a time, a frame apart, cost a scroll a style pass each. */
const GATHER_MS = 120;

/** How long the index is quiet before the names are asked again: a folder being indexed changes it many times a second. */
const QUIET_MS = 400;

export interface NameMarks {
  /** Marks the names of `article`, the page of `file`, from now on: again after each change of the page. */
  mark(article: HTMLElement, file: string): void;
  destroy(): void;
}

export interface NameMarksDeps {
  readonly names: Names;
  /** `cb` on each change of the files here; returns the off switch. */
  onFiles(cb: () => void): () => void;
}

interface Page {
  readonly file: string;
  readonly units: ReadonlyMap<Element, readonly HTMLElement[]>;
  readonly observer: IntersectionObserver;
  readonly near: Set<Element>;
  running: boolean;
}

/** Where a name leads, as its tooltip says it; null for one that is not marked. */
export function markOf(name: WrittenName, leads: readonly Lead[], doc: string, root: string | null): { readonly how: 'one' | 'several'; readonly says: string } | null {
  // A bare word is a file's name or it is a word: `.github` is not marked for the folder, `.github/` is.
  const to = /[\\/]/.test(name.path) ? leads : leads.filter((l) => !l.folder);
  if (to.length > 1) return { how: 'several', says: `Could be any of ${to.length} here` };
  const lead = to[0];
  if (lead === undefined || (lead.path === doc && name.line === undefined && name.anchor === undefined)) return null;
  const line = name.line === undefined || lead.folder ? '' : name.to === undefined ? ` · line ${name.line}` : ` · lines ${name.line}–${name.to}`;
  return { how: 'one', says: `${whereOf(lead, root)}/${basename(lead.path)}${lead.folder ? '/' : ''}${line}` };
}

export function createNameMarks(deps: NameMarksDeps): NameMarks {
  const pages = new Map<HTMLElement, Page>();
  let quiet: ReturnType<typeof setTimeout> | null = null;

  const close = (article: HTMLElement): void => {
    pages.get(article)?.observer.disconnect();
    pages.delete(article);
  };

  /** Asks about the names near the screen, in slices: every answer of a slice is found before the page is written to. */
  const ask = async (article: HTMLElement, page: Page): Promise<void> => {
    const { names } = deps;
    await names.rootSoon(page.file);
    const stale = (): boolean => pages.get(article) !== page || !article.isConnected;
    await new Promise((resolve) => setTimeout(resolve, GATHER_MS));
    await whenIdle(() => undefined);
    if (stale()) return;
    const from = fromOf(names, page.file);
    let here: FilesHere | null = null;
    const asked = new Map<string, ReturnType<typeof markOf>>();
    const queue: HTMLElement[] = [];
    await runSliced(
      (slice) => {
        // The files may have changed between two slices: an answer is of one table or of the other.
        const now = names.here();
        if (now !== here) asked.clear();
        here = now;
        const found: [HTMLElement, ReturnType<typeof markOf>][] = [];
        while (!slice.expired()) {
          if (queue.length === 0) {
            const unit = page.near.values().next().value;
            if (unit === undefined) break;
            page.near.delete(unit);
            queue.push(...page.units.get(unit)!); // scale: the names of one paragraph, item or row
            continue;
          }
          const el = queue.pop()!;
          const text = el.textContent ?? '';
          let mark = asked.get(text);
          if (mark === undefined) {
            const name = readName(text);
            mark = name === null ? null : markOf(name, leadsTo(name.path, from, now), page.file, from.root);
            asked.set(text, mark);
          }
          found.push([el, mark]);
        }
        for (const [el, mark] of found) put(el, mark);
        return page.near.size > 0 || queue.length > 0 ? 'more' : 'done';
      },
      { lane: 'background', stale },
    );
  };

  const wake = (article: HTMLElement, page: Page): void => {
    if (page.running || page.near.size === 0) return;
    page.running = true;
    void ask(article, page).finally(() => {
      page.running = false;
      if (pages.get(article) === page) wake(article, page);
    });
  };

  const watch = (page: Page): void => {
    page.observer.disconnect();
    for (const unit of page.units.keys()) page.observer.observe(unit);
  };

  const off = deps.onFiles(() => {
    if (quiet !== null) clearTimeout(quiet);
    quiet = setTimeout(() => {
      quiet = null;
      for (const [article, page] of pages) article.isConnected ? watch(page) : close(article);
    }, QUIET_MS);
  });

  return {
    mark(article, file) {
      close(article);
      if (typeof IntersectionObserver === 'undefined') return;
      const units = new Map<Element, HTMLElement[]>();
      for (const el of article.querySelectorAll<HTMLElement>(`[${NAME}]`)) {
        const unit = el.closest(UNIT) ?? el;
        const held = units.get(unit);
        if (held) held.push(el);
        else units.set(unit, [el]);
      }
      if (units.size === 0) return;
      const observer = new IntersectionObserver(
        (entries) => {
          for (const { target, isIntersecting } of entries) {
            if (!isIntersecting) continue;
            observer.unobserve(target);
            page.near.add(target);
          }
          wake(article, page);
        },
        { rootMargin: '100% 0px' },
      );
      const page: Page = { file, units, observer, near: new Set(), running: false };
      pages.set(article, page);
      watch(page);
    },
    destroy() {
      off();
      if (quiet !== null) clearTimeout(quiet);
      for (const article of [...pages.keys()]) close(article);
    },
  };
}

/** Writes what a name leads to on its element, only where that changed. */
function put(el: HTMLElement, mark: ReturnType<typeof markOf>): void {
  const how = mark?.how ?? '';
  if (el.getAttribute(NAME) !== how) {
    el.setAttribute(NAME, how);
    if (how === '') for (const name of ['role', 'tabindex', 'title']) el.removeAttribute(name);
    else {
      el.setAttribute('role', 'link');
      el.tabIndex = 0;
    }
  }
  if (mark && el.title !== mark.says) el.title = mark.says;
}
