// The head's path as a field: *Go to folder* (Mod+Shift+G), `/` in a column and a click on the path turn the crumbs into one
// field holding the path. Enter goes: a name jumps to that row in the cursor's column, a path opens the columns there (a file's
// path lists its folder with the cursor on it), Tab completes from one listing of the folder named so far, Esc gives the crumbs
// back. What was typed is spelled by `readTyped` (model.ts) and then only ever handed to the shell's own check
// (`files.mark`), so a path the window may not browse is refused where every other path is.
import { basename } from '@marxy/core/src/index-model/paths.ts';
import { filesPageOf } from '../document/page-address.ts';
import { el } from '../frame/dom.ts';
import type { KitContext } from '../kits/context.ts';
import { completed, completionOf, parentOf, plainPath, readTyped } from './model.ts';
import { composing } from '../keys/event.ts';

export interface GoTo {
  /** Turns the crumbs into the field, holding the path and selected, and puts the caret in it. */
  open(): void;
  /** Gives the crumbs back; `focus` returns the focus to the columns. */
  close(focus: boolean): void;
  isOpen(): boolean;
  dispose(): void;
}

export interface GoToOptions {
  readonly crumbs: HTMLElement;
  readonly kit: KitContext;
  /** This computer's home folder, for `~`. */
  readonly home: string | undefined;
  /** The path the field starts with: the folder the page is on, or nothing. */
  current(): string;
  /** Jumps to the row called `name` in the cursor's column; false when there is none. */
  jumpName(name: string): boolean;
  /** Draws the crumbs again, once the field is gone. */
  restore(): void;
  /** Puts the focus back in the columns. */
  focusColumns(): void;
  destroyed(): boolean;
}

/**
 * The shell's canonical answer for a folder, as the page holds a path (no verbatim prefix, forward slashes). What the
 * reader typed is only a spelling of it: `Notes`, `notes` and `Notes.` are one folder, and the page keeps the answer.
 */
const canonicalOf = (answer: unknown, typed: string): string => {
  if (typeof answer !== 'string' || answer === '') return typed;
  const plain = plainPath(answer.replace(/^\\\\\?\\(?=[A-Za-z]:)/, ''));
  // The desktop shell hands a drive's root back as `C:`, which is the drive's current folder: the page needs `C:/`.
  return /^[A-Za-z]:$/.test(plain) ? `${plain}/` : plain;
};

const codeOf = (e: unknown): string | undefined => (e as { code?: string } | null)?.code;

/** The words for a path the shell would not take, short, naming the path. */
function wordsFor(path: string, e: unknown): string {
  switch (codeOf(e)) {
    case 'not-found': return `Nothing at ${path}`;
    case 'permission': return `${path}: no access`;
    case 'outside': return `${path} is outside what this window browses`;
    default: return `${path} cannot be gone to`;
  }
}

export function createGoTo(o: GoToOptions): GoTo {
  const { crumbs, kit } = o;
  const life = new AbortController();
  let input: HTMLInputElement | null = null;
  /** Each Enter and each Tab press is numbered: an answer that comes after a newer press is dropped. */
  let pressed = 0;
  let listing: AbortController | null = null;

  /** Where `path` leads: its folder, or a file's folder with its name for the cursor; else the words that say why not. */
  async function reach(path: string): Promise<{ folder: string; pick?: string } | string> {
    try {
      return { folder: canonicalOf(await kit.files.mark(path), path) };
    } catch (e) {
      // Only a path that is not a folder may be a file; any other refusal is the answer.
      if (codeOf(e) !== 'invalid') return wordsFor(path, e);
    }
    const parent = parentOf(path);
    if (parent === null) return `${path} is not a folder`;
    try {
      const canonicalParent = canonicalOf(await kit.files.mark(parent), parent);
      const at = await kit.files.stat(path);
      if (at === null) return `Nothing at ${path}`;
      return at.isDir ? { folder: path } : { folder: canonicalParent, pick: basename(path) };
    } catch (e) {
      return wordsFor(path, e);
    }
  }

  async function submit(field: HTMLInputElement): Promise<void> {
    const typed = readTyped(field.value, o.home);
    if (typed.kind === 'refused') {
      kit.say(typed.why);
      return;
    }
    if (typed.kind === 'name') {
      if (o.jumpName(typed.name)) close(true);
      else kit.say(`No name in this column starts with ${typed.name}`);
      return;
    }
    const mine = ++pressed;
    const there = await reach(typed.path);
    if (mine !== pressed || o.destroyed()) return;
    if (typeof there === 'string') {
      kit.say(there);
      return;
    }
    await kit.open(filesPageOf(there.folder, there.pick), { here: true });
    if (!o.destroyed()) close(true);
  }

  /** Tab: one listing of the folder typed so far, and the one folder (or the start the folders share) it leads to. */
  async function complete(field: HTMLInputElement): Promise<void> {
    const c = completionOf(field.value, o.home);
    if (c === null) return;
    const mine = ++pressed;
    listing?.abort();
    const read = (listing = new AbortController());
    try {
      await kit.files.mark(c.dir);
      const l = await kit.files.list(c.dir, read.signal);
      if (mine !== pressed || o.destroyed() || input !== field) return;
      // scale: one pass over one listing (at most 100,000 entries), once per press
      const names: string[] = [];
      for (const e of l.entries) if (e.isDir) names.push(e.name);
      const done = completed(c, names);
      if (done === null) return;
      field.value = done.text;
      field.setSelectionRange(done.text.length, done.text.length);
      if (done.matches > 1) kit.say(`${done.matches} folders start with that`);
    } catch {
      // A folder that is not there, or not allowed, completes to nothing: the reader sees no change, and nothing threw.
    }
  }

  function open(): void {
    if (input) {
      input.focus();
      input.select();
      return;
    }
    const field = el('input', 'marxy-ex-path');
    field.type = 'text';
    field.spellcheck = false;
    field.autocomplete = 'off';
    field.setAttribute('aria-label', 'Go to folder: a path, or a name in this column');
    field.value = o.current();
    field.addEventListener(
      'keydown',
      (e) => {
        if (composing(e)) return;
        if (e.key === 'Enter') void submit(field);
        else if (e.key === 'Escape') close(true);
        else if (e.key === 'Tab' && !e.shiftKey) void complete(field);
        else {
          // The keys of a field are the field's: nothing here reaches the columns' or the window's.
          e.stopPropagation();
          return;
        }
        e.preventDefault();
        e.stopPropagation();
      },
      { signal: life.signal },
    );
    field.addEventListener('blur', () => close(false), { signal: life.signal });
    input = field;
    crumbs.classList.add('marxy-ex-editing');
    crumbs.replaceChildren(field);
    field.focus();
    field.select();
  }

  function close(focus: boolean): void {
    const field = input;
    if (!field) return;
    input = null;
    pressed++;
    listing?.abort();
    crumbs.classList.remove('marxy-ex-editing');
    if (!o.destroyed()) o.restore();
    if (focus && !o.destroyed()) o.focusColumns();
  }

  return {
    open,
    close,
    isOpen: () => input !== null,
    dispose() {
      pressed++;
      listing?.abort();
      life.abort();
      input = null;
    },
  };
}
