/**
 * One pane's open path in Node, over a stand-in page: the real `createOpenPath`, the real notices and the real guard over unsaved
 * changes, with only the view, the shell and the few elements a notice is made of stood in for. A test asks for files, types in
 * the one in front and answers a question by its button's words. The same with the whole app around it is the browser files'.
 */
import type { GuardPane } from '../../src/close.ts';
import type { OpenPath, OpenPathDeps } from '../../src/document/open.ts';
import type { DocumentStore } from '../../src/document/store.ts';

type Listener = (event: { readonly type: string }) => void;

const observers = new Set<() => void>();

/** An element as far as a notice needs one: a tree, attributes and listeners. A selector is a class, an attribute or a tag, the first of those in it. */
class StandIn {
  readonly tagName: string;
  className = '';
  textContent = '';
  tabIndex = -1;
  parentElement: StandIn | null = null;
  children: StandIn[] = [];
  readonly dataset: Record<string, string> = {};
  private readonly attributes = new Map<string, string>();
  private readonly listeners: [string, Listener][] = [];
  readonly classList = { contains: (name: string) => this.className.split(' ').includes(name) };

  constructor(tag: string) {
    this.tagName = tag;
  }
  get isConnected(): boolean {
    return this === root || (this.parentElement?.isConnected ?? false);
  }
  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value);
  }
  getAttribute(name: string): string | null {
    return this.attributes.get(name) ?? null;
  }
  hasAttribute(name: string): boolean {
    return this.attributes.has(name);
  }
  removeAttribute(name: string): void {
    this.attributes.delete(name);
  }
  append(...added: StandIn[]): void {
    for (const el of added) {
      el.parentElement = this;
      this.children.push(el);
    }
  }
  remove(): void {
    if (!this.parentElement) return;
    this.parentElement.children = this.parentElement.children.filter((el) => el !== this);
    this.parentElement = null;
    for (const changed of observers) queueMicrotask(changed);
  }
  replaceChildren(): void {
    for (const el of this.children) el.remove();
  }
  contains(other: StandIn | null): boolean {
    for (let el = other; el; el = el.parentElement) if (el === this) return true;
    return false;
  }
  closest(): StandIn | null {
    return host(this);
  }
  querySelectorAll(selector: string): StandIn[] {
    const [, dot, attribute, tag] = /\.([\w-]+)|\[([\w-]+)|^(\w+)$/.exec(selector) ?? [];
    const is = (el: StandIn): boolean => (dot !== undefined ? el.classList.contains(dot) : attribute !== undefined ? el.hasAttribute(attribute) : el.tagName === tag);
    return this.children.flatMap((el) => [...(is(el) ? [el] : []), ...el.querySelectorAll(selector)]);
  }
  querySelector(selector: string): StandIn | null {
    return this.querySelectorAll(selector)[0] ?? null;
  }
  addEventListener(type: string, listener: Listener): void {
    this.listeners.push([type, listener]);
  }
  click(): void {
    for (const [type, listener] of this.listeners) if (type === 'click') listener({ type });
  }
  focus(): void {
    page.activeElement = this;
  }
}

const root = new StandIn('html');
const host = (el: StandIn): StandIn | null => (el.tagName === 'section' ? el : el.parentElement ? host(el.parentElement) : null);
const page = {
  documentElement: root,
  title: '',
  activeElement: null as StandIn | null,
  createElement: (tag: string) => new StandIn(tag),
  createElementNS: (_: string, tag: string) => new StandIn(tag),
};

/** Hears an element going from the page, a turn later, which is all the guard listens for. */
class Observer {
  private readonly changed: () => void;
  constructor(changed: () => void) {
    this.changed = changed;
  }
  observe(): void {
    observers.add(this.changed);
  }
  disconnect(): void {
    observers.delete(this.changed);
  }
}

// What the modules behind the open path ask of a page as they load, and all that an open and a notice ask of it.
Object.assign(globalThis, { requestAnimationFrame: () => 0, document: page, window: globalThis, HTMLElement: StandIn, Element: StandIn, Node: StandIn, MutationObserver: Observer });
const { createOpenPath } = await import('../../src/document/open.ts');
const { installCloseGuard } = await import('../../src/close.ts');

export type Moment = 'markOpened' | 'readFile' | 'show' | 'typeset' | 'startUserTheme' | 'watch' | 'setTitle' | 'writeFile';

export interface OpenPane {
  readonly path: OpenPath;
  /** The files drawn, in order. */
  readonly shown: string[];
  /** The files written, in order, and what each held. */
  readonly written: [file: string, text: string][];
  /** Types `text` at the start of the document in front. */
  type(text: string): Promise<void>;
  /** The question on screen: its words and its buttons, or null. */
  question(): { readonly text: string; readonly answers: readonly string[] } | null;
  /** Every notice's words, one after another. */
  said(): string;
  /** The question, once it is asked. */
  asked(): Promise<{ readonly text: string; readonly answers: readonly string[] }>;
  /** Presses the question's button of these words. */
  answer(words: string): void;
  /** The pane goes from the window, its notices with it. */
  close(): void;
}

/** Turns of the event loop until `now` holds; `otherwise` is the failure when it never does. */
export async function until(now: () => boolean, otherwise: string): Promise<void> {
  for (let turn = 0; !now(); turn++) {
    if (turn === 1000) throw new Error(otherwise);
    await new Promise((next) => setImmediate(next));
  }
}

/** One pane's open path. `at` hears each step of an open or a save, with the file it is for, and holds the step up while its promise stands. */
export function openPane(at: (moment: Moment, file: string) => void | Promise<void> = () => undefined): OpenPane {
  const shown: string[] = [];
  const written: [string, string][] = [];
  let store: DocumentStore | null = null;
  let running = '';
  const section = new StandIn('section');
  const region = new StandIn('div');
  region.setAttribute('role', 'status');
  const article = new StandIn('article');
  section.append(article, region);
  root.append(section);
  let chain: Promise<unknown> = Promise.resolve();
  const view = {
    host: { article },
    mode: 'rendered',
    serially: <T>(fn: () => Promise<T>): Promise<T> => {
      const run = chain.then(fn, fn);
      chain = run.catch(() => undefined);
      return run;
    },
    beginOpen: () => () => undefined,
    viewer: () => null,
    coming: () => null,
    document: () => store,
    clear: () => void (store = null),
    show: async (next: DocumentStore, o: { onMounted(): void }) => {
      store = next;
      running = next.snapshot().path;
      shown.push(running);
      o.onMounted();
      await at('show', running);
    },
    settled: async () => undefined,
    typeset: async () => at('typeset', running),
    deferredWork: () => null,
    showRenderedChrome: () => undefined,
    warmSource: () => undefined,
    sourceDoc: () => null,
    foldSource: async () => false,
    sourceHeldApart: () => false,
    sourceHasUnfoldedEdits: () => false,
  };
  const deps = {
    shell: {
      can: { ownFolder: false },
      mark: async () => undefined,
      markOpened: async (file: string) => at('markOpened', file),
      stat: async () => ({ size: 4, mtimeMs: 1 }),
      readFile: async (file: string) => {
        await at('readFile', file);
        return new TextEncoder().encode('# A\n');
      },
      writeFileAtomic: async (file: string, bytes: Uint8Array) => {
        await at('writeFile', file);
        written.push([file, new TextDecoder().decode(bytes)]);
      },
      setTitle: async () => at('setTitle', running),
    },
    view,
    viewsOver: () => [],
    watches: {
      watch: async () => {
        await at('watch', running);
        return { live: () => true, catchUp: async () => undefined };
      },
      of: () => null,
    },
    persistence: { flushReading: async () => undefined, trackOpen: () => undefined, storedFor: () => null },
    index: { ensureFor: async () => undefined, rootFor: () => null },
    trust: {},
    config: { applyOnce: async () => undefined, startUserTheme: async () => at('startUserTheme', running), offerThemeDocument: async () => undefined },
    selection: () => null,
    pieces: null,
  } as unknown as OpenPathDeps;
  const path = createOpenPath(deps);
  const guarded = { host: section, view, content: path } as unknown as GuardPane;
  installCloseGuard({ shell: { onCloseRequested: () => () => undefined, confirmClose: async () => undefined }, panes: () => (section.isConnected ? [guarded] : []) });
  const question: OpenPane['question'] = () => {
    const line = region.children.find((el) => el.dataset.noticeKind === 'decision');
    return line ? { text: line.querySelector('.marxy-notice-text')!.textContent, answers: line.querySelectorAll('button').map((b) => b.textContent) } : null;
  };
  return {
    path,
    shown,
    written,
    question,
    said: () => region.querySelectorAll('.marxy-notice-text').map((el) => el.textContent).join('\n'),
    type: async (text) => {
      const open = path.store()!;
      const snap = open.snapshot();
      await open.apply({ range: { file: snap.path, start: 0, end: 0 }, replacement: text, label: 'edit', baseVersion: snap.version });
    },
    asked: async () => {
      await until(() => question() !== null, 'no question was asked');
      return question()!;
    },
    answer: (words) => {
      const button = region.querySelectorAll('button').find((b) => b.textContent === words);
      if (!button) throw new Error(`no ${words} in ${JSON.stringify(question())}`);
      button.click();
    },
    close: () => {
      path.close();
      section.remove();
    },
  };
}
