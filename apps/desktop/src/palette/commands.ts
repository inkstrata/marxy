// What the palette's `>` mode lists, how a chord is spelled, and which command a key press runs.
// Pure: no DOM, so Node tests cover it.
import type { AppContext, Command } from '../commands/registry.ts';
import { fuzzyScore } from './search.ts';
import { isMac } from '../platform.ts';
import { chordsOf } from '../keys/keymap.ts';

/** The palette's command groups, in the order the `>` list shows them. */
export const PALETTE_GROUPS = ['Navigate', 'File', 'View', 'Copy', 'Source', 'Extract', 'Transform'] as const;
export type PaletteGroup = (typeof PALETTE_GROUPS)[number];

/** The operations that rewrite text: the rest of `op.*` is Copy or Extract by name. */
const TRANSFORM_OPS = new Set([
  'align-table-pipes', 'bullets-from-glyphs', 'dedupe-lines', 'demote-heading', 'format-json', 'format-yaml',
  'list-to-bullets', 'list-to-numbers', 'move-section-down', 'move-section-up', 'promote-heading', 'renumber-list', 'sort-list-items', 'toggle-task',
  'unwrap-markdown-fence',
]);

/** The group a command is listed under. Pure, by id, so a new command lands in View until it is named here. */
export function paletteGroupOf(cmd: Pick<Command, 'id'>): PaletteGroup {
  const id = cmd.id;
  if (id.startsWith('transform.') || id.startsWith('outline.move-section-')) return 'Transform';
  if (id.startsWith('op.extract-')) return 'Extract';
  if (id.startsWith('op.copy-') || id.startsWith('selection.copy-') || id.startsWith('cursor.copy') || id.startsWith('copy-as.') || id.startsWith('paste.') || id === 'source.paste-plain' || id === 'source.table-copy-csv') return 'Copy';
  if (id === 'cursor.tick') return 'Transform';
  if (id === 'cursor.edit' || id === 'cursor.source') return 'Source';
  if (id.startsWith('cursor.')) return 'Navigate';
  if (id.startsWith('op.')) return TRANSFORM_OPS.has(id.slice(3)) ? 'Transform' : 'View';
  if (id.startsWith('source.') || id === 'edit.block' || id === 'view.jump-to-source' || id === 'view.toggle-line-numbers') return 'Source';
  if (id.startsWith('nav.') || id.startsWith('tab.') || id.startsWith('selection.') || id.startsWith('view.focus-') || id === 'view.find' || id === 'library.open') return 'Navigate';
  if (id.startsWith('document.') || id.startsWith('trust.') || id.startsWith('collection.') || id.startsWith('kind.') || id.startsWith('compare.') || id.startsWith('palette.drill.')) return 'File';
  return 'View';
}

/**
 * Families of commands that differ by one word: thirteen "Read this file as <kind>" rows would fill the
 * first screen, so the list holds one row that opens the family. Typing the family's phrase lists its members.
 */
const DRILLS: readonly { readonly id: string; readonly idPrefix: string; readonly phrase: string }[] = [
  { id: 'palette.drill.show-as', idPrefix: 'kind.show-as.', phrase: 'Read this file as' },
  { id: 'palette.drill.folder-as', idPrefix: 'kind.folder.', phrase: 'Always open this folder as' },
];

/** A word of a family's phrase, or the start of one (`rea`, `as`): typing it names the family, not a member. */
function isPhraseWord(token: string, phrase: string): boolean {
  return phrase.toLowerCase().split(' ').some((word) => word.startsWith(token));
}

/** What the reader typed beyond the family's own words: `log` in `>read as log`. */
function remainderOf(needle: string, phrase: string): string {
  return needle.split(/\s+/).filter((t) => t !== '' && !isPhraseWord(t, phrase)).join(' ');
}

/** The text the query becomes when a drill row is chosen (the typed remainder kept), or undefined for any other command. */
export function drillText(id: string, query = ''): string | undefined {
  const drill = DRILLS.find((d) => d.id === id);
  if (drill === undefined) return undefined;
  const rest = remainderOf(query.trim().replace(/^>/, '').toLowerCase(), drill.phrase);
  return `${drill.phrase} ${rest === '' ? '' : `${rest}`}`;
}

/** A family collapses only while the query names no member: `>read` collapses, `>log` and `>read as log` list. */
function collapseFamilies(kept: readonly Command[], needle: string): readonly Command[] {
  let out = kept;
  for (const drill of DRILLS) {
    // The phrase typed in full (the state a drill row leaves) lists the members too.
    if (remainderOf(needle, drill.phrase) !== '' || needle.includes(drill.phrase.toLowerCase())) continue;
    const members = out.filter((c) => c.id.startsWith(drill.idPrefix));
    if (members.length < 2) continue;
    const row: Command = {
      id: drill.id,
      title: `${drill.phrase}\u2026`,
      group: members[0]!.group,
      when: () => true,
      run: () => Promise.resolve(),
    };
    out = [...out.filter((c) => !c.id.startsWith(drill.idPrefix)), row];
  }
  return out;
}

/** The commands that apply now, filtered by `query` on the title, in palette group then title order. */
export function paletteCommands(
  all: readonly Command[],
  ctx: AppContext,
  query: string,
): readonly Command[] {
  const needle = query.trim().toLowerCase();
  const kept: Command[] = [];
  for (const c of all) {
    if (c.listed === false || (needle !== '' && fuzzyScore(c.title.toLowerCase(), needle) <= 0)) continue;
    if (c.when(ctx)) {
      kept.push(c);
      continue;
    }
    // Asked for by name but not offered now: listed dimmed with why, so it does not vanish unexplained.
    const why = needle === '' ? null : (c.unavailable?.(ctx) ?? null);
    if (why !== null) kept.push(unavailableRow(c, why));
  }
  return collapseFamilies(kept, needle).slice().sort((a, b) => {
    const g = PALETTE_GROUPS.indexOf(paletteGroupOf(a)) - PALETTE_GROUPS.indexOf(paletteGroupOf(b));
    if (g !== 0) return g;
    const u = Number(a.unavailableNow !== undefined) - Number(b.unavailableNow !== undefined);
    if (u !== 0) return u;
    return a.title < b.title ? -1 : a.title > b.title ? 1 : 0;
  });
}

/** A command that cannot run now, as a row: choosing it says why and does nothing else. */
function unavailableRow(c: Command, why: string): Command {
  return {
    ...c,
    unavailableNow: why,
    when: () => true,
    run: async (ctx) => {
      ctx.closePalette();
      ctx.showNotice(why, { kind: 'refused' });
    },
  };
}

const MAC_KEYS: Readonly<Record<string, string>> = {
  ArrowLeft: '←',
  ArrowRight: '→',
  ArrowUp: '↑',
  ArrowDown: '↓',
  Enter: '↩',
  Escape: '⎋',
  Backspace: '⌫',
  Delete: '⌦',
  Tab: '⇥',
};

/** `Mod+Shift+S` as `⇧⌘S` on a Mac and `Ctrl+Shift+S` elsewhere; a sequence step by step, its letters as they are typed (`g T`). */
export function keyLabel(spec: string, mac: boolean): string {
  if (spec.includes(' ')) return spec.split(' ').map((step) => (/^[a-z]$/.test(step) ? step : /^Shift\+[A-Z]$/.test(step) ? step.slice(-1) : keyLabel(step, mac))).join(' ');
  const parts = spec.split('+');
  const key = parts[parts.length - 1]!;
  const mods = new Set(parts.slice(0, -1));
  const shown = key === 'Plus' ? '+' : key.length === 1 ? key.toUpperCase() : key;
  if (mac) {
    return (
      (mods.has('Ctrl') ? '⌃' : '') +
      (mods.has('Alt') ? '⌥' : '') +
      (mods.has('Shift') ? '⇧' : '') +
      (mods.has('Mod') ? '⌘' : '') +
      (MAC_KEYS[key] ?? shown)
    );
  }
  const out: string[] = [];
  if (mods.has('Mod') || mods.has('Ctrl')) out.push('Ctrl');
  if (mods.has('Alt')) out.push('Alt');
  if (mods.has('Shift')) out.push('Shift');
  out.push(shown);
  return out.join('+');
}

export interface ChordEvent {
  readonly key: string;
  readonly metaKey: boolean;
  readonly ctrlKey: boolean;
  readonly shiftKey: boolean;
  readonly altKey: boolean;
  readonly code?: string;
}

export function chordMatches(event: ChordEvent, spec: string, mac: boolean): boolean {
  const parts = spec.split('+');
  const key = parts[parts.length - 1]!;
  const needMod = parts.includes('Mod');
  // `Plus` is the + key, typed with Shift on some layouts and without on others: Shift is not asked about.
  const needShift = key === 'Plus' ? event.shiftKey : parts.includes('Shift');
  const needAlt = parts.includes('Alt');
  const mod = mac ? event.metaKey : event.ctrlKey;
  // A literal Ctrl (a Mac's Control key, as in Ctrl+[ for back) is checked on its own; off a Mac
  // it is what Mod already means, so that spelling never matches there.
  if (parts.includes('Ctrl') && !(mac && event.ctrlKey && !event.metaKey)) return false;
  // On a Mac, Control is a modifier of its own, not Mod: Control+D is not `d`, nor Control+Command+K `Mod+K`.
  if (mac && event.ctrlKey && !parts.includes('Ctrl')) return false;
  if (needMod !== mod) return false;
  if (!needMod && mod) return false;
  if (needShift !== event.shiftKey) return false;
  if (needAlt !== event.altKey) return false;
  // A letter arrives as `z` without Shift and `Z` with it: `Mod+Z` spells the key, not its case.
  if (key === 'Plus') return event.key === '+';
  if (key.length !== 1) return event.key === key;
  if (event.key.toLowerCase() === key.toLowerCase()) return true;
  // A Cyrillic or Greek layout types `о` on the J key: a letter that is no ASCII is matched by where it sits.
  return /^[a-z]$/i.test(key) && !event.altKey && [...event.key].length === 1 && event.key.charCodeAt(0) > 0x7f && event.code === `Key${key.toUpperCase()}`;
}

/**
 * A key of the page: one character with no Mod, Ctrl or Alt (`j`, `Shift+J`, `]`), or a sequence of
 * them (`g g`). It types a character anywhere else, so it runs only where the dispatcher says the page has the keys.
 */
export function isPageKey(spec: string): boolean {
  return spec.split(' ').every((step) => {
    const parts = step.split('+');
    const key = parts[parts.length - 1]!;
    return (key.length === 1 || key === 'Plus') && parts.slice(0, -1).every((m) => m === 'Shift');
  });
}

export interface KeyOptions {
  readonly inEditable: boolean;
  readonly mac?: boolean;
  /** Focus is on the page and the `verbs` setting is on: a page key may run. Absent, none does. */
  readonly pageKeys?: boolean;
}

/** The command a key press runs: first whose chords (`chordsOf`) match, that may run here, and whose `when` holds; none heard by another listener. */
export function commandForKey(event: ChordEvent, cmds: readonly Command[], ctx: AppContext, opts: KeyOptions): Command | undefined {
  const mac = opts.mac ?? isMac();
  for (const cmd of cmds) {
    if (cmd.heardBy !== undefined || (opts.inEditable && cmd.global !== true)) continue;
    // A sequence (`g t`) is `sequenceFor`'s: its last key alone is another key.
    const specs = chordsOf(cmd).filter((spec) => !spec.includes(' ') && (opts.pageKeys === true || !isPageKey(spec)));
    if (!specs.some((spec) => chordMatches(event, spec, mac))) continue;
    if (!cmd.when(ctx)) continue;
    return cmd;
  }
  return undefined;
}

/**
 * A two-key sequence of the page (`g g`): with `pending` (the first key, pressed just before), the command this key
 * completes; with none, the first key this press is of a sequence whose command holds now. Null for neither.
 */
export function sequenceFor(
  event: ChordEvent,
  cmds: readonly Command[],
  ctx: AppContext,
  pending: string | null,
  mac: boolean,
): { readonly command: Command } | { readonly prefix: string } | null {
  for (const cmd of cmds) {
    if (cmd.heardBy !== undefined) continue;
    for (const spec of chordsOf(cmd)) {
      const steps = spec.split(' ');
      if (steps.length !== 2) continue;
      const [first, second] = steps as [string, string];
      if (pending !== null ? first === pending && chordMatches(event, second, mac) : chordMatches(event, first, mac)) {
        if (!cmd.when(ctx)) continue;
        return pending !== null ? { command: cmd } : { prefix: first };
      }
    }
  }
  return null;
}
