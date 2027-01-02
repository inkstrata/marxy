// The names on a page that lead somewhere are marked, and only those: each is asked about when it comes near the screen, at
// idle, of the index held in memory (leads-to.ts) and never of the disk. A name that leads to one place or to several can be
// followed as a link is, by a click or from the keyboard (selection/view.ts); one that leads nowhere is left as the text it
// is. The mark is attributes on an element that is there already (written.ts), so nothing on the page moves. What was asked
// goes stale with the index, so a changed index has the names near the screen asked again.
//
// Which names are near is asked of the browser for a page that is all there (`mark`). A page that knows it itself says so
// (`near`): one whose rows are drawn again as it scrolls (a big table, a big text), or a session, too long to watch each
// of its parts. Rows drawn again take the answers already had, as they are drawn.
import { basename, fileTypeOf } from '@marxy/core';
import { runSliced } from '../scheduler/index.ts';
import { whenIdle } from '../startup/idle-work.ts';
import { fromSoon, type Names } from './follow.ts';
import { leadsTo, readName, whereOf, type FilesHere, type From, type Lead, type WrittenName } from './leads-to.ts';
import type { LateNames } from './late.ts';
import { canUnfold } from './unfold.ts';
import { NAME, nameIn } from './written.ts';

/** A name that is known to lead somewhere. */
export const LEADS = `[${NAME}="one"], [${NAME}="several"]`;

/**
 * Whether the reader can ask where `el` leads: a name that is marked, or one that leads nowhere and yet is plainly a file's
 * (it has a slash, or an ending Marxy knows), which is told so when asked.
 */
export function canAsk(el: Element): boolean {
  if (el.matches(LEADS)) return true;
  const path = readName(nameIn(el))?.path ?? '';
  return el.hasAttribute(NAME) && (/[\\/]/.test(path) || fileTypeOf(path) !== undefined);
}

/** What is watched: the block or the row a name is in, a page of names having far fewer of those. */
const UNIT = 'p, li, tr, dt, dd, h1, h2, h3, h4, h5, h6';

/** How long names that come near are gathered: marks written a paragraph at a time, a frame apart, cost a scroll a style pass each. */
const GATHER_MS = 120;

/** How long the index is quiet before the names are asked again: a folder being indexed changes it many times a second. */
const QUIET_MS = 400;

/** The answers a page keeps for names drawn again, at most: a log scrolled from end to end has a new name on every line. */
const KEPT = 4096;

/** On a part of a page: the folder its writer was working in, which its names are read from (`fromOf`). A session says it. */
export const CWD = 'data-marxy-cwd';

export const cwdOf = (el: Element): string | null => el.closest(`[${CWD}]`)?.getAttribute(CWD) ?? null;

/** The names of a page that knows itself which of its parts are near the screen. */
export interface NearNames {
  /** What is near may have changed. The names that have an answer are marked at once, the others asked about. */
  look(): void;
  /** Call before the parts are drawn again, and the result after `look`: a name that had the focus has it still. */
  focus(): () => void;
  stop(): void;
}

export interface NameMarks {
  /** Marks the names of `article`, the page of `file`, from now on: again after each change of the page. `late` has those still to be told. */
  mark(article: HTMLElement, file: string, late?: Pick<LateNames, 'owed' | 'tell'>): void;
  /** The names under `root`, part of the page of `file`, whose parts near the screen are what `near` says they are. */
  near(root: HTMLElement, file: string, near: () => readonly Element[]): NearNames;
  destroy(): void;
}

export interface NameMarksDeps {
  readonly names: Names;
  /** `cb` on each change of the files here; returns the off switch. */
  onFiles(cb: () => void): () => void;
}

type Mark = ReturnType<typeof markOf>;

interface Page {
  readonly file: string;
  readonly namesOf: (unit: Element) => Iterable<HTMLElement>;
  /** Parts that came near and are still to be asked about. */
  readonly near: Set<Element>;
  /** The names near the screen, asked again: the files here changed. */
  readonly again: () => void;
  readonly off: () => void;
  /** What was answered, by the folder and the name, of the table `of`. */
  readonly answers: Map<string, Mark>;
  of: FilesHere | null;
  running: boolean;
}

const pageOf = (page: Pick<Page, 'file' | 'namesOf' | 'again' | 'off'>): Page => ({ ...page, near: new Set(), answers: new Map(), of: null, running: false });

const keyOf = (cwd: string | null, text: string): string => (cwd === null ? text : `${cwd}\0${text}`);

/** Where a name leads, as its tooltip says it; null for one that is not marked. */
export function markOf(name: WrittenName, leads: readonly Lead[], doc: string, root: string | null): { readonly how: 'one' | 'several'; readonly says: string; readonly cites: boolean } | null {
  // A bare word is a file's name or it is a word: `.github` is not marked for the folder, `.github/` is.
  const to = /[\\/]/.test(name.path) ? leads : leads.filter((l) => !l.folder);
  if (to.length > 1) return { how: 'several', says: `Could be any of ${to.length} here`, cites: name.line !== undefined };
  const lead = to[0];
  if (lead === undefined || (lead.path === doc && name.line === undefined && name.anchor === undefined)) return null;
  const line = name.line === undefined || lead.folder ? '' : name.to === undefined ? ` · line ${name.line}` : ` · lines ${name.line}–${name.to}`;
  return { how: 'one', says: `${whereOf(lead, root)}/${basename(lead.path)}${lead.folder ? '/' : ''}${line}`, cites: line !== '' };
}

export function createNameMarks(deps: NameMarksDeps): NameMarks {
  const pages = new Map<HTMLElement, Page>();
  let quiet: ReturnType<typeof setTimeout> | null = null;

  const close = (article: HTMLElement): void => {
    pages.get(article)?.off();
    pages.delete(article);
  };

  /** Asks about the names near the screen, in slices: every answer of a slice is found before the page is written to. */
  const ask = async (article: HTMLElement, page: Page): Promise<void> => {
    const { names } = deps;
    const stale = (): boolean => pages.get(article) !== page || !article.isConnected;
    await new Promise((resolve) => setTimeout(resolve, GATHER_MS));
    await whenIdle(() => undefined);
    const froms = new Map<string | null, From>();
    /** Where the names of the parts near now are read from: each folder's top is asked for once. */
    const learn = async (): Promise<void> => {
      for (const unit of page.near) {
        const cwd = cwdOf(unit);
        if (!froms.has(cwd)) froms.set(cwd, await fromSoon(names, page.file, cwd));
      }
    };
    if (stale()) return;
    await learn();
    if (stale()) return;
    const queue: { readonly el: HTMLElement; readonly cwd: string | null }[] = [];
    let unknown = false;
    await runSliced(
      (slice) => {
        // The files may have changed between two slices: an answer is of one table or of the other.
        const now = names.here();
        if (now !== page.of || page.answers.size > KEPT) page.answers.clear();
        page.of = now;
        const found: [HTMLElement, Mark][] = [];
        while (!slice.expired()) {
          if (queue.length === 0) {
            const unit = page.near.values().next().value;
            if (unit === undefined) break;
            const cwd = cwdOf(unit);
            // A part from another folder came near meanwhile: the next turn asks where that is.
            unknown = !froms.has(cwd);
            if (unknown) break;
            page.near.delete(unit);
            // One that left the page since is asked about when it is drawn again.
            if (unit.isConnected) for (const el of page.namesOf(unit)) queue.push({ el, cwd }); // scale: the names of one paragraph, item or row
            continue;
          }
          const { el, cwd } = queue.pop()!;
          const text = nameIn(el);
          const key = keyOf(cwd, text);
          let mark = page.answers.get(key);
          if (mark === undefined) {
            const name = readName(text);
            const from = froms.get(cwd)!;
            mark = name === null ? null : markOf(name, leadsTo(name.path, from, now), page.file, from.root);
            page.answers.set(key, mark);
          }
          found.push([el, mark]);
        }
        for (const [el, mark] of found) put(el, mark);
        return (page.near.size > 0 && !unknown) || queue.length > 0 ? 'more' : 'done';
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

  const off = deps.onFiles(() => {
    if (quiet !== null) clearTimeout(quiet);
    quiet = setTimeout(() => {
      quiet = null;
      for (const [article, page] of pages) article.isConnected ? page.again() : close(article);
    }, QUIET_MS);
  });

  return {
    mark(article, file, late) {
      close(article);
      if (typeof IntersectionObserver === 'undefined') return;
      // What is still to be told is watched as the names in it would be, and told when it comes near.
      const untold = new Set(late?.owed());
      // A part of the page that says itself what is near has its names told and asked about as it does. What
      // stands around it is this page's.
      const own = [...pages.keys()].filter((root) => article.contains(root));
      for (const unit of untold) if (own.some((root) => unit.contains(root) || root.contains(unit))) untold.delete(unit);
      const units = new Map<Element, HTMLElement[]>();
      for (const el of article.querySelectorAll<HTMLElement>(`[${NAME}]`)) {
        if (own.some((root) => root.contains(el))) continue; // scale: one such part a page at most
        const unit = el.closest(UNIT) ?? el;
        const held = units.get(unit);
        if (held) held.push(el);
        else units.set(unit, [el]);
      }
      if (units.size + untold.size === 0) return;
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
      const namesOf = (unit: Element): Iterable<HTMLElement> => {
        if (!untold.has(unit)) return units.get(unit)!;
        late!.tell(unit);
        return unit.querySelectorAll<HTMLElement>(`[${NAME}]`);
      };
      const watch = (): void => {
        observer.disconnect();
        for (const unit of units.keys()) observer.observe(unit);
        for (const unit of untold) observer.observe(unit);
      };
      const page = pageOf({ file, namesOf, again: watch, off: () => observer.disconnect() });
      pages.set(article, page);
      watch();
    },
    near(root, file, near) {
      /** The parts looked at since the files here last changed. */
      let seen = new WeakSet<Element>();
      const page = pageOf({
        file,
        // A part may be a name itself: a long prompt is given by the names of it that are near.
        namesOf: (unit) => (unit.hasAttribute(NAME) ? [unit as HTMLElement] : unit.querySelectorAll<HTMLElement>(`[${NAME}]`)),
        again() {
          seen = new WeakSet();
          page.answers.clear();
          look();
        },
        off: () => undefined,
      });
      const look = (): void => {
        if (pages.get(root) !== page) return;
        for (const unit of near()) {
          if (seen.has(unit)) continue;
          seen.add(unit);
          const cwd = cwdOf(unit);
          let ask = false;
          for (const el of page.namesOf(unit)) {
            const mark = page.answers.get(keyOf(cwd, nameIn(el)));
            if (mark === undefined) ask = true;
            else put(el, mark);
          }
          if (ask) page.near.add(unit);
        }
        wake(root, page);
      };
      pages.set(root, page);
      return {
        look,
        focus() {
          const el = document.activeElement;
          const part = el !== null && root.contains(el) && el.hasAttribute(NAME) ? el.closest('[data-marxy-s]') : null;
          if (part === null) return () => undefined;
          const at = part.getAttribute('data-marxy-s');
          const nth = [...page.namesOf(part)].indexOf(el as HTMLElement);
          return () => {
            const again = root.querySelector(`[data-marxy-s="${at}"]`);
            if (again !== null) [...page.namesOf(again)][nth]?.focus({ preventScroll: true });
          };
        },
        stop: () => close(root),
      };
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
  // Its lines are on the page: it still folds them, whatever became of the file.
  if (how === '' && el.getAttribute('aria-expanded') === 'true') return;
  if (el.getAttribute(NAME) !== how) {
    el.setAttribute(NAME, how);
    if (how === '') for (const name of ['role', 'tabindex', 'title', 'aria-expanded']) el.removeAttribute(name);
    else {
      const unfolds = mark!.cites && canUnfold(el);
      el.setAttribute('role', unfolds ? 'button' : 'link');
      if (unfolds && !el.hasAttribute('aria-expanded')) el.setAttribute('aria-expanded', 'false');
      el.tabIndex = 0;
    }
  }
  if (mark && el.title !== mark.says) el.title = mark.says;
}
