// Settings, in the drawer: a view of config.toml and nothing more. It keeps no state of its own: every row is
// `settings-schema.ts`'s, the value on a control is what `parseConfig` makes of the file, and a change is written at once as
// one top-level line by the function every key already uses (`writeReaderKey`). A changed row can be reset, which removes its
// line and nothing else. A write is made over the bytes the drawer last showed: a config.toml that is something else now (a
// hand edit, another program) is never overwritten; the write is refused and the drawer shows the file as it is. A hand edit
// shows as `theme/config-file.ts` takes it; a field the reader is typing in keeps what was typed, and gives it to the file
// over an edit of the same key only when Enter says so.
import { basename } from '@marxy/core';
import { CATEGORIES, ConfigNotReadableError, drawnCategories, PROPOSALS, proposalsAfter, readSettings, rowsOf, searchSettings, writeFor, type ChoiceOption, type ProposalId, type SettingRow, type SettingsRead, type SettingState } from '@marxy/theme';
import type { AppHandle } from '../app.ts';
import { notify as showNotice, type NoticeInput } from '../notices/index.ts';
import type { ConfigNow } from '../theme/config-file.ts';
import { bundledThemeName } from '../theme/bundled-themes.ts';
import { ConfigChangedError, isReaderKey, resetReaderKey, restoreReaderConfig, writeReaderKey, type ReaderKey } from '../theme/reader-config.ts';
import { inferHomeFromConfig } from '../theme/user-theme.ts';
import { versionRecorder } from '../versions/recorder.ts';
import { onLockdown } from '../lockdown.ts';
import { heedLockdown } from '../lockdown-heed.ts';
import { LOCKDOWN_OFF_ASK, lockdownSays, lockdownShownOn, type LockdownRow } from './lockdown.ts';
import { LEAVES_THIS_MAC, NOTHING_ELSE, bytesText, pathOf, storedOnThisMac, type StoredFile } from './privacy.ts';
import { partChoiceCount } from '../render/parts.ts';
import { forgetPartReadings } from '../render/readings-file.ts';
import { button as marxyButton } from '../frame/dom.ts';
import { commandById, runCommand } from '../frame/branches/run.ts';
import { editConfig } from '../commands/config.ts';
import { notHere } from '../notices/not-here.ts';
import { writeCopy } from '../commands/copy-write.ts';
import { buildAppContext } from '../selection/bind.ts';
import type { VerbMenuRow } from '../selection/verb-menu.ts';
import { movedCount } from '../kits/arrange.ts';
import { kitOn } from '../kits/rail.ts';
import { KITS } from '../kits/registry.ts';
import type { KitDef } from '../kits/types.ts';
import { composing, mayAct } from '../keys/event.ts';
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

  // The file as the page last showed it.
  let exists = false;
  let configPath = '';
  /** Why the file does not read, or null; the rows are then the settings in force, of an earlier file. */
  let trouble: string | null = null;
  let read = readSettings(new Uint8Array());
  let query = '';
  let stored: readonly StoredFile[] | null = null;
  let confirmClear = false;
  let confirmThrow = false;
  let confirmUnlock = false;
  /** The field or slider in the reader's hand: moved, and not given to the file yet. Its row stands as it is until it is. */
  let inHand: HTMLInputElement | HTMLSelectElement | null = null;
  /** Whether a redraw left that row standing, so that it may say what the file no longer does. */
  let rowStands = false;
  /** The key in the reader's hand was given another value in the file meanwhile: leaving the field is no word to write over it. */
  let editedUnderHand = false;
  /** This page took the file itself and says so in its own words. */
  let hush = false;

  // The parts that are built once.
  let field: HTMLInputElement;
  let countEl: HTMLElement;
  let paneEl: HTMLElement;

  const say = (input: NoticeInput): void => {
    showNotice(input);
  };

  // ---- the file --------------------------------------------------------------------------------------------------------

  const settingsOf = (bytes: Uint8Array): SettingsRead => readSettings(bytes, { home: configPath === '' ? undefined : inferHomeFromConfig(configPath) });

  /** Takes the file as it is now: the rows are read from it and drawn. */
  function adopt(now: ConfigNow): void {
    ({ exists, trouble } = now);
    configPath = now.path;
    read = settingsOf(now.inForce);
    render();
  }

  /** The file is something else, by this page's hand, a command's or another program's. The page itself has it already. */
  function changed(now: ConfigNow, outside: boolean): void {
    const hand = rowInHand()?.dataset.marxySetting;
    const was = stateOfKey(hand)?.value;
    adopt(now);
    if (hand !== undefined && stateOfKey(hand)?.value !== was) editedUnderHand = true;
    // One emptied or taken away is said by who read it.
    if (!outside || hush || trouble !== null || now.bytes.length === 0) return;
    const kept = rowStands ? stateOfKey(hand)?.row.label : undefined;
    say({ kind: 'info', text: `config.toml changed on disk; the page shows it as it is now${kept ? `, but for ${kept}, which you are changing` : ''}.`, transient: true });
  }

  /**
   * Writes `change` for `row` over the bytes the page showed. Resolves true when the file was changed. A file that is not those bytes
   * is refused: the page takes the file as it is, applies it, and says the change was not made.
   */
  async function commit(row: SettingRow, change: { readonly toml: string } | { readonly remove: true }, undoable = false, typed?: string): Promise<boolean> {
    if (!isReaderKey(row.key)) return false;
    if (!shell.can.ownFolder) {
      say({ kind: 'refused', text: notHere('ownFolder', `${row.label} was not changed`) });
      render();
      return false;
    }
    // A file that is not TOML is never written to, from any category: the page says so once, and the control stays where the file says.
    if (trouble !== null) {
      sayUnreadable(lostWith(typed));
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
    let prior: Uint8Array = handle.configFile.now().bytes;
    const over = (): Uint8Array => (prior = handle.configFile.now().bytes);
    try {
      const next = 'remove' in change ? await resetReaderKey(shell, key, { expected: over }) : await writeReaderKey(shell, key, change.toml, { expected: over });
      if (next === null) return false;
      void handle.configFile.apply(settingsOf(prior).config, settingsOf(next).config);
      if (undoable && !sameBytes(next, prior)) {
        say({
          kind: 'done',
          text: `Reset ${row.label} to ${row.defaultLabel}`,
          actions: [{ label: 'Undo', onClick: () => void undo(prior, next, row) }],
        });
      }
      return true;
    } catch (e) {
      if (e instanceof ConfigChangedError) {
        await takeQuietly();
        say({
          kind: 'refused',
          text: gone
            ? `config.toml changed on disk as Settings closed, so ${row.label} was not changed.${lostWith(typed)}`
            : `config.toml changed on disk since this page showed it, so ${row.label} was not changed. The page now shows the file as it is; change it again if you still want to.`,
        });
      } else if (e instanceof ConfigNotReadableError) {
        // The file as it is now does not read (or this edit would not leave it so): shown as it is, never repaired.
        render();
        say({ kind: 'refused', text: `${e.message}. Nothing was changed, and the file was not repaired.` });
      } else {
        say({ kind: 'error', text: `config.toml could not be updated · ${e instanceof Error ? e.message : String(e)} · Nothing was changed.` });
      }
      return false;
    }
  }

  /** The file is read again, for a write that was refused: what the page says of it is said with the refusal. */
  async function takeQuietly(): Promise<void> {
    hush = true;
    await handle.configFile.look();
    hush = false;
    // A control that sprang to what was asked goes back to what the file says, though the file is no news.
    render();
  }

  /** The page is gone, and what was typed in it with it: said, since nothing shows it any more. */
  const lostWith = (typed: string | undefined): string => (gone && typed !== undefined ? ` What you typed, ${typed}, was not written.` : '');

  /** One notice, for every attempt: the file does not read, so nothing will be written until it is fixed. */
  function sayUnreadable(more = ''): void {
    say({
      kind: 'refused',
      text: `config.toml cannot be read (${trouble}), so no setting can be changed here until it is fixed. Nothing will be written, and Marxy will not repair it; Advanced opens it in Source.${more}`,
    });
  }

  async function undo(prior: Uint8Array, after: Uint8Array, row: SettingRow): Promise<void> {
    try {
      const next = await restoreReaderConfig(shell, prior, { expected: after });
      if (next !== null) {
        void handle.configFile.apply(settingsOf(after).config, settingsOf(next).config);
        say({ kind: 'done', text: `${row.label} is back to what it was` });
      } else say({ kind: 'refused', text: notHere('ownFolder', `${row.label} was not put back`) });
    } catch (e) {
      if (e instanceof ConfigChangedError) {
        await takeQuietly();
        say({ kind: 'refused', text: 'config.toml changed on disk since the reset, so it was not put back. The page shows the file as it is.' });
      } else say({ kind: 'error', text: `config.toml could not be updated · ${e instanceof Error ? e.message : String(e)}` });
    }
  }

  async function change(row: SettingRow, input: string | boolean | number): Promise<void> {
    if (row.key === 'theme') return changeTheme(row, String(input));
    if (row.key === 'lockdown') return changeLockdown(row, input === true);
    const w = writeFor(row, input);
    if (w === null) return;
    await commit(row, w, false, String(input));
  }

  /** What was typed goes to the file. Where the file's word on the key changed meanwhile, only by Enter: leaving the field asks for nothing. */
  function give(row: SettingRow, typed: string, asked: boolean): void {
    if (asked || !editedUnderHand) void change(row, typed);
    else fileStands(row, typed);
  }

  /** The page is closed on a field with something typed in it: the same as leaving it. Not every engine tells a field taken out that it changed. */
  function giveHalfTyped(): void {
    const state = stateOfKey(rowInHand()?.dataset.marxySetting);
    if (!state || !(inHand instanceof HTMLInputElement) || inHand.type !== 'text' || inHand.value === inHand.defaultValue) return;
    const typed = inHand.value;
    // The file is looked at first: an edit of the key may be there that no watch has told of yet.
    void handle.configFile.look().then((now) => {
      if (settingsOf(now.inForce).states.find((s) => s.row.key === state.row.key)?.value !== state.value) editedUnderHand = true;
      give(state.row, typed, false);
    });
  }

  /** A field left with something typed, over an edit of its key made in the file meanwhile: the edit stands, and what was typed is said. */
  function fileStands(row: SettingRow, typed: string): void {
    editedUnderHand = false;
    render();
    say({ kind: 'info', text: `${row.label} is as config.toml has it now: it was changed there while you typed here. What you typed, ${typed}, was not written; type it again if you still want it.` });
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

  /** On holds at once, before the file is asked to keep it; off is asked once, and is the file's: the next start reads it. */
  async function changeLockdown(row: SettingRow, on: boolean): Promise<void> {
    if (!on) {
      confirmUnlock = true;
      return render();
    }
    confirmUnlock = false;
    try {
      await shell.lockDown();
    } catch (e) {
      say({ kind: 'error', text: `Lockdown could not be turned on · ${e instanceof Error ? e.message : String(e)} · nothing was changed` });
      return render();
    }
    // A file that is not TOML is never written to, and Marxy starts with Lockdown on while it is so: the row says it.
    if (trouble !== null) return render();
    if (!(await commit(row, { toml: 'true' })) && !read.config.lockdown && trouble === null) say({ kind: 'refused', text: 'Lockdown is on until Marxy closes. config.toml does not ask for it, so the next start would not have it on.' });
  }

  async function lockdownOff(): Promise<void> {
    confirmUnlock = false;
    const row = rowsOf('privacy').find((r) => r.key === 'lockdown');
    if (!row || !(await commit(row, { toml: 'false' }))) render();
    paneEl.querySelector<HTMLElement>('[data-marxy-control="lockdown"]')?.focus();
  }

  const lockdownRow = (state: SettingState): LockdownRow => ({ why: shell.lockdown.why, asked: state.value === true, unparseable: trouble !== null });

  async function reset(state: SettingState): Promise<void> {
    if (state.row.key === 'lockdown') return changeLockdown(state.row, false);
    await commit(state.row, { remove: true }, true);
  }

  /** One proposal switched: the `proposals` line is written again naming only those that differ from their defaults, or taken out. */
  async function changeProposal(id: ProposalId, on: boolean): Promise<void> {
    const row = rowsOf('proposals')[0];
    if (!row) return;
    const toml = proposalsAfter(read.config.proposalsNamed, id, on);
    await commit(row, toml === null ? { remove: true } : { toml });
  }

  // ---- drawing --------------------------------------------------------------------------------------------------------------

  const configName = (): string => basename(configPath) || 'config.toml';
  const stateOfKey = (key: string | undefined): SettingState | undefined => read.states.find((s) => s.row.key === key);
  const stateOf = (row: SettingRow): SettingState => stateOfKey(row.key)!;
  const changedCount = (rows?: readonly SettingRow[]): number => read.states.filter((s) => s.changed && (rows === undefined || rows.includes(s.row))).length;

  /** The pointer went down here and is not up yet: its click is of what it went down on, so nothing is drawn again until then. */
  let pressed: AbortController | null = null;
  /** A redraw waits for the pointer. */
  let drawWaits = false;

  /** A control is pressed. A menu's list stands open after the pointer is up, so its row is in hand until a choice, or until it is left. */
  function press(event: PointerEvent): void {
    if (event.target instanceof HTMLSelectElement) {
      take(event.target);
      return;
    }
    pressed?.abort();
    const press = (pressed = new AbortController());
    const up = (): void => {
      press.abort();
      // The click comes right after the pointer is up, and with it what the control does.
      setTimeout(() => {
        if (pressed !== null && pressed !== press) return;
        pressed = null;
        // A slider let go where it was taken up gives nothing to the file: its row may be drawn again.
        if (inHand instanceof HTMLInputElement && inHand.type === 'range' && inHand.value === inHand.defaultValue) {
          inHand = null;
          drawWaits ||= rowStands;
        }
        if (drawWaits) render();
      });
    };
    window.addEventListener('pointerup', up, { signal: press.signal });
    window.addEventListener('pointercancel', up, { signal: press.signal });
  }

  /** `control` is in the reader's hand from now on. */
  function take(control: HTMLInputElement | HTMLSelectElement): void {
    if (inHand !== control) editedUnderHand = false;
    inHand = control;
  }

  function render(): void {
    if (!root) return;
    drawWaits = pressed !== null;
    if (drawWaits) return;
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
    if (focusedClear !== undefined && !paneEl.contains(document.activeElement)) (clearButton(focusedClear) ?? afterClear(focusedClear))?.focus();
  }

  function unreadableWarning(): HTMLElement {
    return el('p', 'marxy-settings-warning', `config.toml cannot be read (${trouble}). The settings in force stand, and no change can be made here until the file is fixed. Marxy never repairs it; Advanced opens it in Source.`);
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
    if (inHand === null || (inHand instanceof HTMLInputElement && inHand.value !== inHand.defaultValue)) return;
    const row = rowInHand();
    inHand = null;
    if (!rowStands || !row) return;
    rowStands = false;
    // Left for something pressed, which may be in this very row.
    if (pressed !== null) {
      drawWaits = true;
      return;
    }
    const state = stateOfKey(row.dataset.marxySetting);
    if (state) row.replaceWith(buildRow(state));
  }

  function paneParts(): HTMLElement[] {
    const out: HTMLElement[] = [];
    if (trouble !== null) out.push(unreadableWarning());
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
    if (state.invalid && byLook === null) bits.push(`${row.key === 'lockdown' ? 'the file’s value is neither true nor false, so Lockdown is on' : `the file’s value is not one this key takes, so ${row.control.kind === 'range' ? valueWords(row, state.value) : 'the default'} is in force`}`);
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

    if (row.key === 'lockdown') {
      const says = lockdownSays(lockdownRow(state));
      if (says !== null) {
        const line = el('p', 'marxy-setting-why', says);
        line.id = `${id}-now`;
        describedBy.push(line.id);
        text.append(line);
      }
      if (confirmUnlock) text.append(asking('lockdown-', LOCKDOWN_OFF_ASK, 'Turn off at the next start', () => (confirmUnlock = false), lockdownOff));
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
      const lockdown = row.key === 'lockdown' ? lockdownRow(state) : null;
      input.checked = lockdown ? lockdownShownOn(lockdown) : value === true;
      // Nothing turns it off while the file cannot be read: neither this switch nor the next start.
      input.disabled = disabled || (lockdown !== null && lockdown.unparseable && lockdown.why !== null);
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
      const asRead = out.textContent;
      input.addEventListener('input', () => {
        out.textContent = input.value === input.defaultValue ? asRead : `${input.value} ${c.unit}`;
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
      // Enter gives what was typed to the file whatever is there; leaving the field does not, over an edit made there meanwhile.
      let entered = false;
      input.addEventListener('keydown', (event) => {
        entered = !composing(event) && event.key === 'Enter' && mayAct(event);
      });
      input.addEventListener('change', () => {
        // Taken out with the page: the page has given it already.
        if (gone) return;
        const asked = entered;
        entered = false;
        give(row, input.value, asked);
      });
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
        if (f.kind.id === 'versions' || f.kind.id === 'drafts') li.tabIndex = -1;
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
    if (shell.lockdown.why !== null) leaves.append(el('p', 'marxy-settings-lede', 'Lockdown is on: Marxy opens no link and fetches no image.'));
    const list = el('ul', 'marxy-settings-leaves');
    for (const l of LEAVES_THIS_MAC) {
      if (l.needs !== undefined && !shell.can[l.needs]) continue;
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

  /** The question was answered and is gone, and the focus with it: it goes to the button that asked, or to its row when there is nothing left to clear. */
  function afterClear(name: string): HTMLElement | null {
    const of = name.startsWith('drafts-') ? 'drafts' : 'versions';
    const ask = clearButton(of === 'drafts' ? 'drafts-ask' : 'ask');
    return ask?.matches(':enabled') ? ask : paneEl.querySelector<HTMLElement>(`[data-marxy-stored="${of}"]`);
  }

  /** The question before something goes for good, Cancel first; `of` begins the name its buttons carry. */
  function asking(of: '' | 'drafts-' | 'lockdown-', words: string, label: string, close: () => void, run: () => Promise<void>): HTMLElement {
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
      if (of === 'lockdown-') paneEl.querySelector<HTMLElement>('[data-marxy-control="lockdown"]')?.focus();
      else clearButton(`${of}ask`)?.focus();
    });
    const go = marxyButton(label, { kind: 'danger', className: 'marxy-settings-button-danger' });
    go.type = 'button';
    go.dataset.marxyClear = `${of}confirm`;
    go.addEventListener('click', () => {
      // A click gives a button no focus on a Mac; the row it leaves is found by it.
      go.focus();
      void run();
    });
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
      if (event.target instanceof HTMLInputElement && (event.target.type === 'text' || event.target.type === 'range')) take(event.target);
    });
    paneEl.addEventListener('pointerdown', press);
    // The press is over: what the click does is drawn as it does it.
    paneEl.addEventListener('click', () => (pressed = null), { capture: true });
    // Given to the file, by the control's own listener: the redraw after the write is of every row. It comes before the field is left.
    paneEl.addEventListener('change', () => (inHand = null), { capture: true });
    paneEl.addEventListener('focusout', letGo);
    section.append(label, countEl, paneEl);
    return section;
  }

  async function start(): Promise<void> {
    // The file first: nothing is drawn from a guess, and a file that cannot be read is said, not hidden.
    const now = await handle.configFile.look();
    if (gone) return;
    root = build();
    host.append(root);
    query = opts.query ?? '';
    field.value = query;
    adopt(now);
    offFile = handle.configFile.onChange(changed);
    if (trouble !== null) sayUnreadable();
  }

  // Thrown away from a notice or from Versions while this page is up: the folder is read again.
  const offLeft = handle.panes().left()?.onLeft(() => {
    if (stored !== null) void refreshStored();
  });

  // Lockdown came on: its row, and what can leave.
  const offLockdown = onLockdown(() => render());
  // The rows a look sets say whose look it is: drawn again as the look changes, and as the reader goes to a page in another.
  const offLook = onLookChange(() => render());
  const offFocus = handle.panes().onChange((e) => {
    if (e.kind === 'focus' && looksOn()) render();
  });

  let gone = false;
  let offFile: (() => void) | undefined;
  void start();
  return () => {
    gone = true;
    offMenu();
    offLook();
    offFocus();
    offLeft?.();
    offLockdown();
    offFile?.();
    pressed?.abort();
    const page = root;
    if (page) giveHalfTyped();
    root = null;
    page?.remove();
  };
}
