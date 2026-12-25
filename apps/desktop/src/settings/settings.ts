// Settings, in the drawer: a view of config.toml and nothing more. It keeps no state of its own: every row is
// `settings-schema.ts`'s, the value on a control is what `parseConfig` makes of the file, and a change is written at once as
// one top-level line by the function every key already uses (`writeReaderKey`). A changed row can be reset, which removes its
// line and nothing else. A write is made over the bytes the drawer last showed: a config.toml that is something else now (a
// hand edit, another program) is never overwritten; the write is refused and the drawer shows the file as it is. A hand edit
// shows at once, through a watch on the config folder; a field the reader is typing in keeps what was typed.
import { basename, dirname, sameFilePath } from '@marxy/core';
import { CATEGORIES, ConfigNotReadableError, drawnCategories, PROPOSALS, proposalsAfter, readSettings, rowsOf, searchSettings, writeFor, type ChoiceOption, type ProposalId, type SettingRow, type SettingState } from '@marxy/theme';
import type { AppHandle } from '../app.ts';
import { notify as showNotice, type NoticeInput } from '../notices/index.ts';
import { applyAppConfig } from '../theme/app-config.ts';
import { bundledThemeName, themeMeant } from '../theme/bundled-themes.ts';
import { ConfigChangedError, isReaderKey, resetReaderKey, restoreReaderConfig, writeReaderKey, type ReaderKey } from '../theme/reader-config.ts';
import { applyBundledTheme, currentThemeName, inferHomeFromConfig } from '../theme/user-theme.ts';
import { setColumnGuideChoice, setShowWhitespaceChoice } from '../source/view-aids.ts';
import { setLineNumbersChoice } from '../source/line-numbers.ts';
import { versionRecorder } from '../versions/recorder.ts';
import { LEAVES_THIS_MAC, NOTHING_ELSE, bytesText, pathOf, storedOnThisMac, type StoredFile } from './privacy.ts';
import { partChoiceCount } from '../render/parts.ts';
import { forgetPartReadings } from '../render/readings-file.ts';
import { button as marxyButton } from '../frame/dom.ts';
import { commandById, runCommand } from '../frame/branches/run.ts';
import { editConfig } from '../commands/config.ts';
import { writeCopy } from '../commands/copy-write.ts';
import { buildAppContext } from '../selection/bind.ts';
import type { VerbMenuRow } from '../selection/verb-menu.ts';
import { movedCount } from '../kits/arrange.ts';
import { kitOn } from '../kits/rail.ts';
import { KITS } from '../kits/registry.ts';
import type { KitDef } from '../kits/types.ts';
import { composing } from '../keys/event.ts';
import { looksOn, onLookChange, turnLooksOff } from '../look/store.ts';
import { setByLook, valueWords, type SetByLook } from './by-look.ts';

/** The proposals that switch a kit: switched in Kits, with the other kits, not listed among the ways of working here. */
const KIT_PROPOSALS: ReadonlySet<string> = new Set((KITS as readonly KitDef[]).flatMap((k) => (k.proposal === undefined ? [] : [k.proposal])));

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className !== undefined) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const sameBytes = (a: Uint8Array, b: Uint8Array): boolean => a.length === b.length && a.every((v, i) => v === b[i]);
const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/** Draws Settings into `host` (the drawer's body); returns what takes it out. */
export function mountSettings(host: HTMLElement, handle: AppHandle, opts: { readonly query?: string } = {}): () => void {
  const shell = handle.shell;

  let root: HTMLElement | null = null;
  let teardown: Array<() => void> = [];

  // The file as the page last showed it: what a write is made over, and what the rows are read from.
  let bytes: Uint8Array = new Uint8Array();
  let exists = false;
  let configPath = '';
  let read = readSettings(bytes);
  let query = '';
  let stored: readonly StoredFile[] | null = null;
  let confirmClear = false;
  let confirmThrow = false;
  /** The field or slider in the reader's hand: moved, and not given to the file yet. Its row stands as it is until it is. */
  let inHand: HTMLInputElement | null = null;
  /** Whether a redraw left that row standing, so that it may say what the file no longer does. */
  let rowStands = false;
  /** This page's own changes under way, settled when the last of them is written and shown. */
  let own: Promise<unknown> = Promise.resolve();

  // The parts that are built once.
  let field: HTMLInputElement;
  let countEl: HTMLElement;
  let paneEl: HTMLElement;

  const say = (input: NoticeInput): void => {
    showNotice(input);
  };

  // ---- the file --------------------------------------------------------------------------------------------------------

  async function readConfig(): Promise<{ readonly bytes: Uint8Array; readonly exists: boolean }> {
    if (!shell.can.ownFolder) return { bytes: new Uint8Array(), exists: false };
    configPath = (await shell.configPaths()).config;
    try {
      // A look, not a read the stale-write guard counts as seen: every write reads for itself.
      return { bytes: await (shell.peekFile ?? shell.readFile)(configPath), exists: true };
    } catch (e) {
      if ((e as { code?: string } | null)?.code === 'not-found') return { bytes: new Uint8Array(), exists: false };
      throw e;
    }
  }

  /** Takes `next` as the file now: the rows are read from it and drawn; `apply` puts it on the page as a hand edit would be. */
  function adopt(next: Uint8Array, opts: { readonly apply: boolean; readonly exists?: boolean }): void {
    const before = read.config;
    bytes = next;
    if (opts.exists !== undefined) exists = opts.exists;
    read = readSettings(next, { home: configPath === '' ? undefined : inferHomeFromConfig(configPath) });
    if (root) render();
    if (opts.apply) void applyLive(before, read.config);
  }

  /** The page as the file now says it: the same application the launch gives (`applyAppConfig`), the Source aids, the theme. */
  async function applyLive(before: typeof read.config, now: typeof read.config): Promise<void> {
    applyAppConfig(document.documentElement, now);
    // A key that is absent speaks for nothing: the file's kind decides (the choices are `null`), whatever was chosen before.
    setLineNumbersChoice(now.lineNumbers ?? null);
    setShowWhitespaceChoice(now.showWhitespace ?? null);
    setColumnGuideChoice(now.columnGuide ?? null);
    try {
      const source = await import('../source/editor.ts');
      const editor = source.activeSourceEditor();
      if (editor) {
        const { resolveLineNumbers } = await import('../source/line-numbers.ts');
        const { resolveShowWhitespace } = await import('../source/view-aids.ts');
        editor.setLineNumbers(resolveLineNumbers(editor.buffer.path));
        // `setLineNumbers` records its argument as a choice; only the file's own word is one.
        setLineNumbersChoice(now.lineNumbers ?? null);
        source.setShowWhitespaceInView(editor.view, resolveShowWhitespace());
        await source.refreshColumnGuide(editor.view, editor.buffer.path);
      }
    } catch {
      /* no Source editor mounted: the next Source entry reads the choices */
    }
    // A theme the file names that is bundled (or none): apply it. A theme folder is the launch's business (user-theme.ts).
    const named = themeMeant(now.theme);
    let themeMoved = false;
    if (named !== null && currentThemeName() !== named) {
      await applyBundledTheme(named);
      themeMoved = true;
    }
    const layoutMoved = themeMoved || before.size !== now.size || before.variant !== now.variant || before.typeset !== now.typeset || before.measure !== now.measure || before.chromeSize !== now.chromeSize;
    if (layoutMoved) await handle.relayout();
  }

  /**
   * Writes `change` for `row` over the bytes the page showed. Resolves true when the file was changed. A file that is not those bytes
   * is refused: the page takes the file as it is, applies it, and says the change was not made.
   */
  function commit(row: SettingRow, change: { readonly toml: string } | { readonly remove: true }, undoable = false): Promise<boolean> {
    return ours(commitNow(row, change, undoable));
  }

  /** Counts `change` among the page's own, so a look at the file waits for it: a line this page is writing is no news from outside. */
  function ours<T>(change: Promise<T>): Promise<T> {
    own = Promise.allSettled([own, change]);
    return change;
  }

  async function commitNow(row: SettingRow, change: { readonly toml: string } | { readonly remove: true }, undoable: boolean): Promise<boolean> {
    if (!isReaderKey(row.key) || !shell.can.ownFolder) return false;
    // A file that is not TOML is never written to, from any category: the page says so once, and the control stays where the file says.
    if (read.unparseable) {
      sayUnreadable();
      render();
      return false;
    }
    // A look came to paint the page while the control was in hand: the row says so in its place.
    if (row.byLook === true && looksOn()) {
      render();
      return false;
    }
    const key: ReaderKey = row.key;
    // What the write is over is read when it runs (the writes queue): a change right behind another is over what the first left.
    let prior: Uint8Array = bytes;
    const priorExists = exists;
    const over = (): Uint8Array => (prior = bytes);
    try {
      const next = 'remove' in change ? await resetReaderKey(shell, key, { expected: over }) : await writeReaderKey(shell, key, change.toml, { expected: over });
      if (next === null) return false;
      adopt(next, { apply: true, exists: priorExists || !sameBytes(next, prior) });
      if (undoable && !sameBytes(next, prior)) {
        say({
          kind: 'done',
          text: `Reset ${row.label} to ${row.defaultLabel}`,
          actions: [{ label: 'Undo', onClick: () => void ours(undo(prior, next, row)) }],
        });
      }
      return true;
    } catch (e) {
      if (e instanceof ConfigChangedError) {
        adopt(e.current, { apply: true, exists: true });
        say({
          kind: 'refused',
          text: `config.toml changed on disk since this page showed it, so ${row.label} was not changed. The page now shows the file as it is; change it again if you still want to.`,
        });
      } else if (e instanceof ConfigNotReadableError) {
        // The file as it is now does not read (or this edit would not leave it so): shown as it is, never repaired.
        adopt(bytes, { apply: false });
        say({ kind: 'refused', text: `${e.message}. Nothing was changed, and the file was not repaired.` });
      } else {
        say({ kind: 'error', text: `config.toml could not be updated · ${e instanceof Error ? e.message : String(e)} · Nothing was changed.` });
      }
      return false;
    }
  }

  /** One notice, for every attempt: the file does not read, so nothing will be written until it is fixed. */
  function sayUnreadable(): void {
    say({
      kind: 'refused',
      text: 'config.toml cannot be read (it is not valid TOML), so no setting can be changed here until it is fixed. Nothing will be written, and Marxy will not repair it; Advanced opens it in Source.',
    });
  }

  async function undo(prior: Uint8Array, after: Uint8Array, row: SettingRow): Promise<void> {
    try {
      const next = await restoreReaderConfig(shell, prior, { expected: after });
      if (next !== null) {
        adopt(next, { apply: true });
        say({ kind: 'done', text: `${row.label} is back to what it was` });
      }
    } catch (e) {
      if (e instanceof ConfigChangedError) {
        adopt(e.current, { apply: true, exists: true });
        say({ kind: 'refused', text: 'config.toml changed on disk since the reset, so it was not put back. The page shows the file as it is.' });
      } else say({ kind: 'error', text: `config.toml could not be updated · ${e instanceof Error ? e.message : String(e)}` });
    }
  }

  async function change(row: SettingRow, input: string | boolean | number): Promise<void> {
    if (row.key === 'theme') return changeTheme(row, String(input));
    const w = writeFor(row, input);
    if (w === null) return;
    await commit(row, w);
  }

  /** A theme: the file first (so a refused write changes nothing), then the sheet; a folder it replaces is said, with the way back. */
  async function changeTheme(row: SettingRow, value: string): Promise<void> {
    const w = writeFor(row, value);
    if (w === null) return;
    const replaced = read.config.theme?.trim() ?? '';
    const named = replaced !== '' && bundledThemeName(replaced) === null ? replaced : null;
    if (await commit(row, w) && named !== null) {
      say({ kind: 'done', text: `Theme changed. config.toml no longer names the theme folder ${named}; the folder is untouched. To use it again, set theme = "${named}" in config.toml.` });
    }
  }

  async function reset(state: SettingState): Promise<void> {
    await commit(state.row, { remove: true }, true);
  }

  /** One proposal switched: the `proposals` line is written again naming only those that differ from their defaults, or taken out. */
  async function changeProposal(id: ProposalId, on: boolean): Promise<void> {
    const row = rowsOf('proposals')[0];
    if (!row) return;
    const toml = proposalsAfter(read.config.proposalsNamed, id, on);
    await commit(row, toml === null ? { remove: true } : { toml });
  }

  let looking = false;
  let lookAgain = false;
  /** Takes the file as it is after the watch heard of it. One look at a time: a save is often several events, and the last look is the one that counts. */
  async function reloadFromDisk(): Promise<void> {
    lookAgain = true;
    if (looking) return;
    looking = true;
    while (lookAgain && root) {
      lookAgain = false;
      const before = own;
      await before;
      try {
        const now = await readConfig();
        // The page began a change of its own while it read: what it read may be from before that.
        if (own !== before) lookAgain = true;
        else if (root && !(sameBytes(now.bytes, bytes) && now.exists === exists)) {
          adopt(now.bytes, { apply: true, exists: now.exists });
          const kept = rowStands ? stateOfKey(rowInHand()?.dataset.marxySetting)?.row.label : undefined;
          say({ kind: 'info', text: `config.toml changed on disk; the page shows it as it is now${kept ? `, but for ${kept}, which you are changing` : ''}.`, transient: true });
        }
      } catch {
        /* unreadable now: the page keeps what it showed, and a write would read the file again and say */
      }
    }
    looking = false;
  }

  // ---- drawing --------------------------------------------------------------------------------------------------------------

  const configName = (): string => basename(configPath) || 'config.toml';
  const stateOfKey = (key: string | undefined): SettingState | undefined => read.states.find((s) => s.row.key === key);
  const stateOf = (row: SettingRow): SettingState => stateOfKey(row.key)!;
  const changedCount = (rows?: readonly SettingRow[]): number => read.states.filter((s) => s.changed && (rows === undefined || rows.includes(s.row))).length;

  function render(): void {
    if (!root) return;
    const focusedKey = (document.activeElement as HTMLElement | null)?.closest<HTMLElement>('[data-marxy-setting]')?.dataset.marxySetting;
    const focusedControl = document.activeElement instanceof HTMLElement ? document.activeElement.dataset.marxyControl : undefined;
    const focusedClear = document.activeElement instanceof HTMLElement ? document.activeElement.dataset.marxyClear : undefined;
    drawPane();
    const n = changedCount();
    countEl.textContent = n === 0 ? `${configName()} \u00b7 nothing changed` : `${configName()} \u00b7 ${plural(n, 'setting', 'settings')} changed`;
    if (focusedKey !== undefined && paneEl.contains(document.activeElement) === false) {
      const target = paneEl.querySelector<HTMLElement>(`[data-marxy-setting="${focusedKey}"] ${focusedControl ? `[data-marxy-control="${focusedControl}"]` : '[data-marxy-control]'}`);
      target?.focus();
    }
    if (focusedClear !== undefined && !paneEl.contains(document.activeElement)) clearButton(focusedClear)?.focus();
  }

  function unreadableWarning(): HTMLElement {
    return el('p', 'marxy-settings-warning', 'config.toml is not valid TOML, so the page shows the defaults and no change can be made here until the file is fixed. Marxy never repairs it; Advanced opens it in Source.');
  }

  /** Draws the pane again, all but the row in the reader's hand: that one stays in the page, with its caret and what was typed. */
  function drawPane(): void {
    const next = document.createDocumentFragment();
    for (const part of paneParts()) next.append(part);
    const row = rowInHand();
    const stand = row === null ? null : next.querySelector(`[data-marxy-setting="${row.dataset.marxySetting}"]`);
    rowStands = stand !== null;
    if (row === null || stand === null) {
      paneEl.replaceChildren(next);
      return;
    }
    drawAround(row.parentElement!, stand.parentElement!);
    drawAround(row, stand);
  }

  /** Puts what stands around `stand` around `kept`, in place of what is there. `kept` itself never leaves the page. */
  function drawAround(kept: Element, stand: Element): void {
    for (const child of [...kept.parentNode!.childNodes]) if (child !== kept) child.remove();
    const around = stand.parentNode!;
    while (around.firstChild !== stand) kept.before(around.firstChild!);
    while (stand.nextSibling) kept.parentNode!.append(stand.nextSibling);
  }

  const rowInHand = (): HTMLElement | null => (paneEl.contains(inHand) ? inHand!.closest<HTMLElement>('[data-marxy-setting]') : null);

  /**
   * The field in the reader's hand is left. With nothing changed in it, its row is drawn again if a redraw had left it standing. One
   * left while it holds something else is left by the window, for the editor config.toml is open in, say: it is still in hand.
   */
  function letGo(): void {
    if (inHand === null || inHand.value !== inHand.defaultValue) return;
    const row = rowInHand();
    inHand = null;
    if (!rowStands || !row) return;
    rowStands = false;
    const state = stateOfKey(row.dataset.marxySetting);
    if (state) row.replaceWith(buildRow(state));
  }

  function paneParts(): HTMLElement[] {
    const out: HTMLElement[] = [];
    if (read.unparseable) out.push(unreadableWarning());
    if (query.trim() !== '') {
      const hits = searchSettings(query).filter((h) => h.row.category !== 'proposals');
      const proposals = proposalRows(query);
      if (hits.length === 0 && proposals.length === 0) {
        out.push(el('p', 'marxy-dnote', `No setting matches “${query.trim()}”. Try one word, or the name of a key of config.toml.`));
        return out;
      }
      for (const c of drawnCategories()) {
        if (c.id === 'proposals') {
          if (proposals.length > 0) out.push(group(c.title, proposals, kitsNote()));
          continue;
        }
        const inCategory = hits.filter((h) => h.row.category === c.id);
        if (inCategory.length > 0) out.push(group(c.title, inCategory.map((h) => buildRow(stateOf(h.row), h.via))));
      }
      return out;
    }
    for (const c of CATEGORIES) {
      const rows = rowsOf(c.id);
      const parts = c.id === 'proposals' ? proposalRows('') : rows.map((r) => buildRow(stateOf(r)));
      if (c.id === 'privacy') parts.push(privacyPanel());
      if (c.id === 'advanced') parts.push(advancedPanel());
      if (parts.length > 0) out.push(group(c.title, parts, c.id === 'proposals' ? kitsNote() : undefined));
    }
    return out;
  }

  function group(title: string, rows: HTMLElement[], note?: HTMLElement): HTMLElement {
    const section = el('section', 'marxy-dsec marxy-settings-group');
    const head = el('div', 'marxy-dlab');
    head.append(el('span', '', title));
    section.append(head);
    if (note) section.append(note);
    section.append(...rows);
    return section;
  }

  /** A button that opens Kits in the drawer, in place of Settings. */
  function toKits(label: string): HTMLButtonElement {
    const b = marxyButton(label);
    b.type = 'button';
    b.addEventListener('click', () => void runCommand(handle, 'branch.kits'));
    return b;
  }

  /** The line at the head of Proposals: kits are not switched here. */
  function kitsNote(): HTMLElement {
    const p = el('p', 'marxy-dnote marxy-settings-kits-note', 'Kits are switched in Kits. ');
    p.append(toKits('Open Kits'));
    return p;
  }

  function buildRow(state: SettingState, via?: string): HTMLElement {
    const { row } = state;
    const byLook = setByLook(state, handle.panes().focused);
    const id = `marxy-setting-${row.key}`;
    const r = el('div', 'marxy-setting');
    r.dataset.marxySetting = row.key;
    if (state.changed) r.dataset.marxyChanged = 'true';
    if (state.disabled !== null && byLook === null) r.dataset.marxyDisabled = 'true';
    // A control that wants room (a slider, a row of choices) sits under the words; a switch, a menu and a field sit beside them.
    if (byLook || row.control.kind === 'range' || row.control.kind === 'text' || (row.control.kind === 'choice' && row.control.options.length <= 4)) r.dataset.marxyWide = 'true';

    // The dot: a changed value carries it; it is a button, and clicking it resets the key. Never colour alone: it has a name and a title.
    // A value that is not in force has none: taking its line out would change nothing the reader sees.
    const dotCell = el('div', 'marxy-setting-dot-cell');
    if (state.changed && byLook === null && state.disabled === null) {
      const dot = el('button', 'marxy-setting-dot');
      dot.type = 'button';
      dot.dataset.marxyDot = row.key;
      const said = `Reset ${row.label} to its default, ${row.defaultLabel}`;
      dot.setAttribute('aria-label', said);
      dot.title = said;
      dot.append(el('span', 'marxy-setting-dot-mark'));
      dot.addEventListener('click', () => void reset(state));
      dotCell.append(dot);
    }

    const text = el('div', 'marxy-setting-text');
    const label = el('label', 'marxy-setting-label', row.label);
    label.htmlFor = id;
    const describedBy: string[] = [];
    const desc = el('p', 'marxy-setting-desc', row.description);
    desc.id = `${id}-desc`;
    describedBy.push(desc.id);
    text.append(label, desc);
    const meta = el('p', 'marxy-setting-meta');
    meta.append(el('code', 'marxy-setting-key', row.key));
    const bits: string[] = [];
    if (row.resettable && byLook === null) bits.push(state.changed ? `Changed · default: ${row.defaultLabel}` : `Default: ${row.defaultLabel}`);
    if (state.invalid && byLook === null) bits.push(`the file’s value is not one this key takes, so ${row.control.kind === 'range' ? valueWords(row, state.value) : 'the default'} is in force`);
    if (via === 'key' || via === 'words') bits.push(via === 'key' ? `Matches the key ${row.key}` : 'Matches a word of its name');
    meta.append(document.createTextNode(bits.length ? ` · ${bits.join(' · ')}` : ''));
    text.append(meta);
    if (row.coupling?.note !== undefined) {
      const note = el('p', 'marxy-setting-note', row.coupling.note);
      note.id = `${id}-note`;
      describedBy.push(note.id);
      text.append(note);
    }
    const reason = byLook?.why ?? state.disabled;
    if (reason !== null) {
      const why = el('p', 'marxy-setting-why', reason);
      why.id = `${id}-why`;
      describedBy.push(why.id);
      text.append(why);
    }

    const control = el('div', 'marxy-setting-control');
    control.append(byLook ? lookControl(row, byLook, id, describedBy.join(' ')) : buildControl(state, id, describedBy.join(' ')));
    r.append(dotCell, text, control);
    return r;
  }

  /** A row a look sets: what it has, the way to it, and for the theme the way back to one. */
  function lookControl(row: SettingRow, by: SetByLook, id: string, describedBy: string): HTMLElement {
    const wrap = el('div', 'marxy-settings-look-control');
    const out = el('span', 'marxy-settings-table-summary', by.now);
    out.id = id;
    out.tabIndex = -1;
    out.dataset.marxyControl = row.key;
    out.setAttribute('aria-describedby', describedBy);
    const open = marxyButton('Open Look');
    open.type = 'button';
    open.addEventListener('click', () => void runCommand(handle, 'look.open'));
    wrap.append(out, open);
    if (row.key === 'theme') {
      const theme = marxyButton('Use the theme');
      theme.type = 'button';
      theme.addEventListener('click', () => turnLooksOff());
      wrap.append(theme);
    }
    return wrap;
  }

  /** A row per proposal that `q` names (by its name, its words or its key; every one for an empty query or "proposals"). */
  function proposalRows(q: string): HTMLElement[] {
    const words = q.trim().toLowerCase();
    const shown = PROPOSALS.filter((p) => words === '' || 'proposals'.startsWith(words) || p.name.toLowerCase().includes(words) || p.description.toLowerCase().includes(words) || p.id.includes(words.replace(/ /g, '_')));
    // A kit's proposal is switched in Kits: browsing does not list it, and a search that names it finds the way there.
    return shown.filter((p) => !KIT_PROPOSALS.has(p.id) || (words !== '' && !'proposals'.startsWith(words))).map((p) => {
      if (KIT_PROPOSALS.has(p.id)) {
        const r = el('div', 'marxy-setting');
        r.dataset.marxySetting = `proposals.${p.id}`;
        const text = el('div', 'marxy-setting-text');
        text.append(el('span', 'marxy-setting-label', p.name), el('p', 'marxy-setting-desc', `${p.description} A kit: switched in Kits, with the others.`));
        const control = el('div', 'marxy-setting-control');
        control.append(toKits('Open Kits'));
        r.append(el('div', 'marxy-setting-dot-cell'), text, control);
        return r;
      }
      const key = `proposals.${p.id}`;
      const id = `marxy-setting-proposal-${p.id}`;
      const on = read.config.proposals[p.id];
      const changed = on !== p.default;
      const r = el('div', 'marxy-setting');
      r.dataset.marxySetting = key;
      if (changed) r.dataset.marxyChanged = 'true';
      const dotCell = el('div', 'marxy-setting-dot-cell');
      const defaultLabel = p.default ? 'On' : 'Off';
      if (changed) {
        const dot = el('button', 'marxy-setting-dot');
        dot.type = 'button';
        const said = `Reset ${p.name} to its default, ${defaultLabel}`;
        dot.setAttribute('aria-label', said);
        dot.title = said;
        dot.append(el('span', 'marxy-setting-dot-mark'));
        dot.addEventListener('click', () => void changeProposal(p.id, p.default));
        dotCell.append(dot);
      }
      const text = el('div', 'marxy-setting-text');
      const label = el('label', 'marxy-setting-label', p.name);
      label.htmlFor = id;
      const desc = el('p', 'marxy-setting-desc', p.description);
      desc.id = `${id}-desc`;
      const meta = el('p', 'marxy-setting-meta');
      meta.append(el('code', 'marxy-setting-key', key), document.createTextNode(` · ${changed ? `Changed · default: ${defaultLabel}` : `Default: ${defaultLabel}`}`));
      text.append(label, desc, meta);
      const input = el('input', 'marxy-settings-switch');
      input.type = 'checkbox';
      input.id = id;
      input.setAttribute('role', 'switch');
      input.setAttribute('aria-describedby', desc.id);
      input.dataset.marxyControl = key;
      input.checked = on;
      input.addEventListener('change', () => void changeProposal(p.id, input.checked));
      const control = el('div', 'marxy-setting-control');
      control.append(input);
      r.append(dotCell, text, control);
      return r;
    });
  }

  function buildControl(state: SettingState, id: string, describedBy: string): HTMLElement {
    const { row, value } = state;
    const disabled = state.disabled !== null;
    const c = row.control;
    const mark = <T extends HTMLElement>(node: T): T => {
      node.dataset.marxyControl = row.key;
      if (describedBy !== '') node.setAttribute('aria-describedby', describedBy);
      return node;
    };
    if (c.kind === 'toggle') {
      const input = mark(el('input', 'marxy-settings-switch'));
      input.type = 'checkbox';
      input.id = id;
      input.setAttribute('role', 'switch');
      input.checked = value === true;
      input.disabled = disabled;
      input.addEventListener('change', () => void change(row, input.checked));
      return input;
    }
    if (c.kind === 'choice') {
      const current = value === null ? '' : String(value);
      // The option the file's value is: the unset option stands for the default, which an absent key means.
      const isSelected = (o: ChoiceOption): boolean => (o.unset ? (row.default === null ? value === null : current === String(row.default)) : o.value === current);
      const options: Array<ChoiceOption & { readonly orphan?: true }> = [...c.options];
      // A value in force that no option names (a theme folder; a value from another Marxy): shown as it is, never silently replaced.
      if (value !== null && !options.some(isSelected)) options.push({ value: current, label: row.key === 'theme' ? `Folder ${current}` : current, orphan: true });
      if (options.length > 4) {
        const select = mark(el('select', 'marxy-settings-select'));
        select.id = id;
        select.disabled = disabled;
        for (const o of options) {
          const option = el('option', undefined, o.label);
          option.value = o.value;
          option.selected = o.orphan === true || isSelected(o);
          option.disabled = o.orphan === true;
          select.append(option);
        }
        select.addEventListener('change', () => void change(row, select.value));
        return select;
      }
      const group = mark(el('div', 'marxy-settings-segmented'));
      group.id = id;
      group.setAttribute('role', 'radiogroup');
      group.setAttribute('aria-label', row.label);
      options.forEach((o, i) => {
        const labelEl = el('label', 'marxy-settings-segment');
        const input = el('input');
        input.type = 'radio';
        input.name = id;
        input.value = o.value;
        input.checked = o.orphan === true || isSelected(o);
        input.disabled = disabled || o.orphan === true;
        if (i === 0) input.dataset.marxyControl = row.key;
        input.addEventListener('change', () => {
          if (input.checked) void change(row, o.value);
        });
        labelEl.append(input, el('span', 'marxy-settings-segment-label', o.label));
        group.append(labelEl);
      });
      return group;
    }
    if (c.kind === 'range') {
      const wrap = el('div', 'marxy-settings-range');
      const fallback = typeof row.default === 'number' ? row.default : Math.round((c.min + c.max) / 2);
      const input = mark(el('input', 'marxy-settings-slider'));
      input.type = 'range';
      input.id = id;
      input.min = String(c.min);
      input.max = String(c.max);
      input.step = String(c.step);
      input.defaultValue = String(typeof value === 'number' ? value : 13 >= c.min && 13 <= c.max && row.default === null ? 13 : fallback);
      input.disabled = disabled;
      const out = el('output', 'marxy-settings-range-value', typeof value === 'number' ? `${value} ${c.unit}` : row.defaultLabel);
      out.htmlFor = id;
      input.addEventListener('input', () => {
        out.textContent = `${input.value} ${c.unit}`;
      });
      input.addEventListener('change', () => void change(row, Number(input.value)));
      wrap.append(input, out);
      return wrap;
    }
    if (c.kind === 'text') {
      const input = mark(el('input', 'marxy-settings-text'));
      input.type = 'text';
      input.id = id;
      input.placeholder = c.placeholder;
      input.defaultValue = typeof value === 'string' ? value : '';
      input.disabled = disabled;
      input.spellcheck = false;
      input.autocomplete = 'off';
      input.addEventListener('change', () => void change(row, input.value));
      return input;
    }
    if (c.kind === 'elsewhere') {
      // Set somewhere else: what it is now, and the way there.
      const wrap = el('div', 'marxy-settings-table-control');
      const out = mark(el('span', 'marxy-settings-table-summary', elsewhereSummary(row)));
      out.id = id;
      out.tabIndex = -1;
      const go = marxyButton(`Arrange in ${c.where}`);
      go.type = 'button';
      go.addEventListener('click', () => void runCommand(handle, c.command));
      wrap.append(out, go);
      return wrap;
    }
    // A table: what it holds, and the way to the file.
    const wrap = el('div', 'marxy-settings-table-control');
    const summary =
      row.key === 'kind' ? plural(read.config.kindRules.length, 'rule', 'rules')
      : row.key === 'command' ? plural(read.config.commands.length, 'command', 'commands')
      : read.config.linuxWeightOffset === null ? 'Not set' : `weight_offset = ${read.config.linuxWeightOffset}`;
    const out = mark(el('span', 'marxy-settings-table-summary', summary));
    out.id = id;
    out.tabIndex = -1;
    const open = marxyButton('Edit in config.toml');
    open.type = 'button';
    open.addEventListener('click', () => void openConfigInSource());
    open.disabled = !exists;
    wrap.append(out, open);
    return wrap;
  }

  /** What a row set elsewhere holds now, in a few words. */
  function elsewhereSummary(row: SettingRow): string {
    if (row.key !== 'rail') return '';
    const n = movedCount(read.config.rail, (id) => (KITS as readonly KitDef[]).some((k) => k.id === id && kitOn(k)));
    return read.config.rail === null ? 'Marxy’s order' : n === 0 ? 'Your order, as Marxy’s' : `${plural(n, 'button', 'buttons')} moved`;
  }

  // ---- Privacy -------------------------------------------------------------------------------------------------------------

  async function refreshStored(): Promise<void> {
    try {
      stored = await storedOnThisMac(shell);
    } catch {
      stored = [];
    }
    if (root && query.trim() === '') render();
  }

  function privacyPanel(): HTMLElement {
    const panel = el('div', 'marxy-settings-privacy');
    const files = el('section', 'marxy-settings-group');
    files.dataset.marxyPrivacy = 'stored';
    files.append(el('h3', 'marxy-settings-group-title', 'Stored on this Mac'));
    files.append(el('p', 'marxy-settings-lede', 'Marxy’s own files, plain and apart from your documents. This list is read from the folders now, and nothing here changes them except Forget how parts are read, Clear all versions and Throw away unsaved changes.'));
    if (stored === null) {
      files.append(el('p', 'marxy-settings-lede', 'Reading the folders…'));
      void refreshStored();
    } else if (stored.length === 0) {
      files.append(el('p', 'marxy-settings-lede', 'This shell keeps no files of Marxy’s.'));
    } else {
      const list = el('ul', 'marxy-settings-stored');
      for (const f of stored) {
        const li = el('li', 'marxy-settings-stored-item');
        li.dataset.marxyStored = f.kind.id;
        const head = el('div', 'marxy-settings-stored-head');
        head.append(el('code', 'marxy-settings-stored-name', f.kind.name));
        const size = f.count === 0 ? 'not written yet' : f.kind.family ? (f.bytes === 0 ? f.kind.family.say(f.items) : `${f.kind.family.say(f.items)}, ${bytesText(f.bytes)}`) : bytesText(f.bytes);
        head.append(el('span', 'marxy-settings-stored-size', size));
        li.append(head, el('p', 'marxy-settings-stored-holds', f.kind.holds));
        const where = el('p', 'marxy-settings-stored-path', pathOf(f));
        where.title = pathOf(f);
        li.append(where);
        if (f.kind.id === 'versions') li.append(clearVersions(f));
        if (f.kind.id === 'drafts') li.append(throwDrafts(f));
        if (f.kind.id === 'readings') li.append(forgetReadings());
        list.append(li);
      }
      files.append(list);
    }
    const leaves = el('section', 'marxy-settings-group');
    leaves.dataset.marxyPrivacy = 'leaves';
    leaves.append(el('h3', 'marxy-settings-group-title', 'What can leave this Mac'));
    leaves.append(el('p', 'marxy-settings-lede', 'Each thing you can do that sends something, and what it sends. Marxy opens no connection of its own, and the page it shows you has no network.'));
    const list = el('ul', 'marxy-settings-leaves');
    for (const l of LEAVES_THIS_MAC) {
      const li = el('li', 'marxy-settings-leave');
      li.dataset.marxyLeave = l.id;
      li.dataset.marxyBuilt = String(l.built);
      const title = el('strong', 'marxy-settings-leave-action', l.action);
      li.append(title);
      if (!l.built) li.append(el('span', 'marxy-settings-leave-status', 'Not built yet'));
      const dl = el('dl', 'marxy-settings-leave-facts');
      dl.append(el('dt', undefined, 'Sends'), el('dd', undefined, l.sends), el('dt', undefined, 'To'), el('dd', undefined, l.to));
      li.append(dl);
      list.append(li);
    }
    leaves.append(list, el('p', 'marxy-settings-nothing-else', NOTHING_ELSE));
    panel.append(files, leaves);
    return panel;
  }

  /** Asks before something goes for good, with Cancel under the reader's hand. Only this puts the focus there: a later redraw leaves it where it is. */
  function askFirst(of: '' | 'drafts-'): void {
    if (of === '') confirmClear = true;
    else confirmThrow = true;
    render();
    clearButton(`${of}cancel`)?.focus();
  }

  const clearButton = (name: string): HTMLElement | null => paneEl.querySelector<HTMLElement>(`[data-marxy-clear="${name}"]`);

  /** The question before something goes for good, Cancel first; `of` begins the name its buttons carry. */
  function asking(of: '' | 'drafts-', words: string, label: string, close: () => void, run: () => Promise<void>): HTMLElement {
    const box = el('div', 'marxy-settings-clear');
    box.dataset.marxyConfirm = 'true';
    const ask = el('p', 'marxy-settings-clear-ask', words);
    ask.setAttribute('role', 'alert');
    const row = el('div', 'marxy-settings-clear-actions');
    const cancel = marxyButton('Cancel');
    cancel.type = 'button';
    cancel.dataset.marxyClear = `${of}cancel`;
    cancel.addEventListener('click', () => {
      close();
      render();
      clearButton(`${of}ask`)?.focus();
    });
    const go = marxyButton(label, { kind: 'danger', className: 'marxy-settings-button-danger' });
    go.type = 'button';
    go.dataset.marxyClear = `${of}confirm`;
    go.addEventListener('click', () => void run());
    row.append(cancel, go);
    box.append(ask, row);
    return box;
  }

  /** *Throw away unsaved changes*: what no open document holds. That of the documents open now goes with a save, or with the setting. */
  function throwDrafts(f: StoredFile): HTMLElement {
    const offer = handle.panes().left();
    const { listed, drafts, bytes } = offer?.waits() ?? { listed: 0, drafts: 0, bytes: 0 };
    if (confirmThrow && drafts > 0) {
      const ask = `Throw away the unsaved changes that wait for an answer, ${plural(drafts, 'draft', 'drafts')}, ${bytesText(bytes)} in all? This is permanent. Your files are not touched, and what you have typed in the documents open now stays.`;
      return asking('drafts-', ask, 'Throw away unsaved changes', () => (confirmThrow = false), throwAll);
    }
    const box = el('div', 'marxy-settings-clear');
    if (drafts > 0) box.append(el('p', 'marxy-settings-stored-holds', `${plural(drafts, 'draft waits', 'drafts wait')} for an answer. Versions lists ${drafts === 1 ? 'it' : 'them'}.`));
    const button = marxyButton('Throw away unsaved changes…');
    button.type = 'button';
    button.dataset.marxyClear = 'drafts-ask';
    button.disabled = drafts === 0;
    if (drafts === 0) button.title = f.items === 0 ? 'Nothing is kept' : listed > 0 ? 'What waits was kept by a newer Marxy, and is left for it' : 'What is kept is of the documents open now: close them first, or turn off Keep unsaved changes';
    button.addEventListener('click', () => askFirst('drafts-'));
    box.append(button);
    return box;
  }

  async function throwAll(): Promise<void> {
    confirmThrow = false;
    const done = await handle.panes().left()?.throwAll();
    if (!done) return render();
    if (done.errors.length > 0) {
      const first = done.errors[0] as { message?: unknown } | undefined;
      say({ kind: 'refused', text: `Some unsaved changes could not be thrown away · ${String(first?.message ?? first)} · What was thrown away stays so.` });
    } else say({ kind: 'done', text: done.thrown === 0 ? 'Nothing was left to throw away' : `Threw away ${plural(done.thrown, 'draft', 'drafts')}` });
    await refreshStored();
  }

  /** *Clear all versions*: asks first, and says it is permanent. There is no undo: the copies are overwritten with zeros. */
  function clearVersions(f: StoredFile): HTMLElement {
    const recorder = versionRecorder();
    if (confirmClear) {
      const ask = `Clear the versions of ${plural(f.items, 'file', 'files')}, ${bytesText(f.bytes)} in all? This is permanent: the copies are overwritten and cannot be restored. Your documents are not touched.`;
      return asking('', ask, 'Clear all versions', () => (confirmClear = false), clearAll);
    }
    const box = el('div', 'marxy-settings-clear');
    const button = marxyButton('Clear all versions…');
    button.type = 'button';
    button.dataset.marxyClear = 'ask';
    button.disabled = recorder === null || f.count === 0;
    if (recorder === null) button.title = 'Versions are not running in this window';
    else if (f.count === 0) button.title = 'No versions are kept';
    button.addEventListener('click', () => askFirst(''));
    box.append(button);
    return box;
  }

  async function clearAll(): Promise<void> {
    const recorder = versionRecorder();
    confirmClear = false;
    if (!recorder) return render();
    const result = await recorder.clearAll();
    if (result.errors.length > 0) {
      const first = result.errors[0] as { message?: unknown } | undefined;
      say({ kind: 'refused', text: `Some versions could not be cleared · ${String(first?.message ?? first)} · What was cleared stays cleared.` });
    } else {
      say({ kind: 'done', text: result.files === 0 ? 'No versions are kept' : `Cleared ${plural(result.cleared, 'version', 'versions')} of ${plural(result.files, 'file', 'files')}` });
    }
    await refreshStored();
  }

  /** Every part read as guessed again, and readings.json emptied. A choice is made again in a part's block menu. */
  function forgetReadings(): HTMLElement {
    const box = el('div', 'marxy-settings-clear');
    const { files, parts } = partChoiceCount();
    if (parts > 0) box.append(el('p', 'marxy-settings-stored-holds', `${plural(parts, 'part', 'parts')} of ${plural(files, 'file', 'files')} read as you chose.`));
    const button = marxyButton('Forget how parts are read');
    button.type = 'button';
    button.dataset.marxyForget = 'readings';
    button.disabled = parts === 0;
    if (parts === 0) button.title = 'Every part is read as guessed';
    button.addEventListener('click', () => void (async () => {
      const how = await forgetPartReadings();
      say(how === 'newer' || how === 'unreadable'
        ? { kind: 'refused', text: `Every part is read as guessed in this window · ${how === 'newer' ? 'readings.json was written by a newer Marxy' : 'readings.json could not be read'} and is unchanged` }
        : { kind: 'done', text: `Every part is read as guessed again · ${plural(parts, 'choice', 'choices')} forgotten` });
      await refreshStored();
    })());
    box.append(button);
    return box;
  }

  // ---- Advanced ------------------------------------------------------------------------------------------------------------

  function advancedPanel(): HTMLElement {
    const panel = el('section', 'marxy-settings-group marxy-settings-advanced');
    panel.append(el('h3', 'marxy-settings-group-title', 'config.toml'));
    panel.append(el('p', 'marxy-settings-lede', 'This page is a view of one file. Everything it changes is a line of it, and everything else in the file is kept as you wrote it.'));
    const path = el('p', 'marxy-settings-stored-path', configPath === '' ? 'No config folder in this shell' : configPath);
    path.title = configPath;
    panel.append(path);
    const open = marxyButton('Open config.toml in Source');
    open.type = 'button';
    open.dataset.marxyAdvanced = 'open-source';
    open.disabled = !exists;
    if (!exists) open.title = 'config.toml does not exist yet; changing a setting creates it';
    open.addEventListener('click', () => void openConfigInSource());
    panel.append(open);
    if (read.unknownKeys.length > 0) {
      const p = el('p', 'marxy-settings-lede');
      p.append(document.createTextNode('Kept as they are, because Marxy does not know them: '));
      read.unknownKeys.forEach((k, i) => {
        if (i > 0) p.append(document.createTextNode(', '));
        p.append(el('code', undefined, k));
      });
      panel.append(p);
    }
    if (read.warnings.length > 0) {
      const ul = el('ul', 'marxy-settings-warnings');
      for (const w of read.warnings) ul.append(el('li', undefined, w));
      panel.append(el('p', 'marxy-settings-lede', 'What Marxy said about the file when it read it:'), ul);
    }
    return panel;
  }

  async function openConfigInSource(): Promise<void> {
    if (configPath === '' || !exists) return;
    await editConfig(handle);
  }

  /**
   * A setting's row, right-clicked: back to Marxy's value (what its dot does, when it has one), its name in config.toml
   * copied, and config.toml in Source. A right-click in its control is the field's own.
   */
  function rowMenu(target: Element): { readonly label: string; readonly rows: readonly VerbMenuRow[] } | undefined {
    const r = target.closest<HTMLElement>('[data-marxy-setting]');
    if (!r || !host.contains(r)) return undefined;
    const key = r.dataset.marxySetting ?? '';
    const name = r.querySelector('.marxy-setting-label')?.textContent ?? key;
    const dot = r.querySelector<HTMLButtonElement>('.marxy-setting-dot');
    const edit = commandById(handle, 'config.edit');
    const rows: VerbMenuRow[] = [
      ...(dot ? [{ command: null, title: 'Back to Marxy’s value', key: 'settings.reset', group: 'do' as const, run: () => dot.click() }] : []),
      { command: null, title: 'Copy its name in config.toml', key: 'settings.copy-key', group: 'copy', run: () => void writeCopy(buildAppContext(handle), { text: key }, `Copied ${key}`) },
      ...(edit ? [{ command: edit, title: 'Edit config.toml', group: 'find' as const }] : []),
    ];
    return { label: name, rows };
  }
  const offMenu = handle.contextMenus().provideMenu(host, ({ target }) => rowMenu(target));

  // ---- the build --------------------------------------------------------------------------------------------------------

  function build(): HTMLElement {
    const section = el('div', 'marxy-settings');
    section.setAttribute('data-marxy-settings', '');
    const label = el('label', 'marxy-dfield');
    field = el('input');
    field.type = 'search';
    field.placeholder = 'Find a setting';
    field.title = 'Search by name, by what a setting does, or by its key in config.toml';
    field.setAttribute('aria-label', 'Find a setting');
    field.spellcheck = false;
    field.autocomplete = 'off';
    field.addEventListener('input', () => {
      query = field.value;
      render();
    });
    field.addEventListener('keydown', (event) => {
      if (composing(event)) return;
      if (event.key === 'Escape' && field.value !== '') {
        event.preventDefault();
        event.stopPropagation();
        field.value = '';
        query = '';
        render();
      } else if ((event.key === 'Enter' && query.trim() !== '') || event.key === 'ArrowDown') {
        event.preventDefault();
        paneEl.querySelector<HTMLElement>('[data-marxy-control]')?.focus();
      }
    });
    label.append(field);
    countEl = el('p', 'marxy-dnote marxy-settings-count');
    countEl.setAttribute('aria-live', 'polite');
    paneEl = el('div', 'marxy-settings-pane');
    paneEl.setAttribute('role', 'region');
    paneEl.setAttribute('aria-label', 'Settings');
    paneEl.addEventListener('input', (event) => {
      if (event.target instanceof HTMLInputElement && (event.target.type === 'text' || event.target.type === 'range')) inHand = event.target;
    });
    // Given to the file, by the control's own listener: the redraw after the write is of every row. It comes before the field is left.
    paneEl.addEventListener('change', () => (inHand = null), { capture: true });
    paneEl.addEventListener('focusout', letGo);
    section.append(label, countEl, paneEl);
    return section;
  }

  async function start(): Promise<void> {
    // The file first: nothing is drawn from a guess, and a file that cannot be read is said, not hidden.
    try {
      const now = await readConfig();
      bytes = now.bytes;
      exists = now.exists;
    } catch (e) {
      bytes = new Uint8Array();
      exists = false;
      showNotice({ kind: 'error', text: `config.toml could not be read · ${e instanceof Error ? e.message : String(e)} · Settings shows the defaults.` });
    }
    if (gone) return;
    read = readSettings(bytes, { home: configPath === '' ? undefined : inferHomeFromConfig(configPath) });
    root = build();
    host.append(root);
    query = opts.query ?? '';
    field.value = query;
    render();
    if (read.unparseable) sayUnreadable();
    // A hand edit to config.toml shows at once: a watch on its folder, which also hears the drawer's own writes (the same bytes: nothing to do).
    if (shell.watch !== undefined && configPath !== '') {
      const file = configPath;
      let watching: { close(): void } | null = null;
      let closed = false;
      void shell.watch(dirname(file), (events) => {
        // By file, not by letter: one file can be spelled with `\` or `/`, and in more than one case.
        if (events.some((e) => sameFilePath(e.path, file) || (e.to !== undefined && sameFilePath(e.to, file)))) void reloadFromDisk();
      }).then((h) => {
        if (closed) h.close();
        else watching = h;
      }, () => undefined);
      teardown.push(() => {
        closed = true;
        watching?.close();
      });
    }
  }

  // Thrown away from a notice or from Versions while this page is up: the folder is read again.
  const offLeft = handle.panes().left()?.onLeft(() => {
    if (stored !== null) void refreshStored();
  });

  // The rows a look sets say whose look it is: drawn again as the look changes, and as the reader goes to a page in another.
  const offLook = onLookChange(() => render());
  const offFocus = handle.panes().onChange((e) => {
    if (e.kind === 'focus' && looksOn()) render();
  });

  let gone = false;
  void start();
  return () => {
    gone = true;
    offMenu();
    offLook();
    offFocus();
    offLeft?.();
    for (const off of teardown) off();
    teardown = [];
    root?.remove();
    root = null;
  };
}
