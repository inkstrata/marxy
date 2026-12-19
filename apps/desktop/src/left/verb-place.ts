// Where a panel row's verbs sit in its menu: each verb's group in the menu's one order (selection/verb-menu.ts) and
// whether it may wait behind "All actions…". A panel writes its verbs as `[key, word, act]` (types.ts `Verb`); this reads
// the group from the key and the word, so every panel's verbs are placed by one table, here, and a verb a panel adds
// later falls into Do until the table names it. The row's menu (Enter, the foot's "all", a right-click) is built from
// `verbRows`, and only from it. Pure: no DOM.
import type { MenuGroup, VerbMenuRow } from '../selection/verb-menu.ts';
import type { Verb } from './types.ts';

export interface VerbPlace {
  readonly group: MenuGroup;
  /** It may move behind "All actions…" when the menu is full. */
  readonly wait?: true;
}

/**
 * The words of a verb, by the group they belong in, tried in this order against the verb's word in lower case. `o` (what a
 * click or Enter does) is always Do and never waits; a verb no line names is one of the row's own, also Do.
 */
const PLACES: readonly (readonly [RegExp, VerbPlace])[] = [
  // The same thing, opened somewhere else, or shown beside the row.
  [/^open beside$/, { group: 'elsewhere' }],
  [/^open it in columns$/, { group: 'elsewhere', wait: true }],
  [/^open it$/, { group: 'elsewhere' }],
  [/^read as\b/, { group: 'elsewhere' }],
  [/^read the patch$/, { group: 'elsewhere' }],
  [/^(peek|hide)\b/, { group: 'elsewhere' }],
  // What can be taken out.
  [/^copy where it is$/, { group: 'copy', wait: true }],
  [/^copy the commit id$/, { group: 'copy', wait: true }],
  [/^copy\b/, { group: 'copy' }],
  [/^export\b/, { group: 'copy' }],
  // Where else it is.
  [/^its metadata$/, { group: 'find', wait: true }],
  [/^compare\b/, { group: 'find', wait: true }],
  [/^where it is written$/, { group: 'find' }],
  [/^find in\b/, { group: 'find' }],
  [/^show them in source$/, { group: 'find' }],
  // What writes: to the document, a setting, the list, the disk.
  [/^(un)?pin$/, { group: 'change' }],
  [/^(stop keeping|keep)$/, { group: 'change' }],
  [/^(edit|note|collect|save|discard|restore|delete|sort|promote|demote)$/, { group: 'change' }],
  [/^(remove|rename|undo|fold|forget|replace|take it off|clear older|move (up|down))\b/, { group: 'change' }],
  // The panel's own arrangement: which of the file's parts it marks.
  [/^(only|show everything)\b/, { group: 'view' }],
];

const DO: VerbPlace = { group: 'do' };

/** Where the verb bound to `bind` and called `label` sits in its row's menu. */
export function verbPlace(bind: string, label: string): VerbPlace {
  if (bind === 'o') return DO;
  const word = label.trim().toLowerCase();
  for (const [words, place] of PLACES) if (words.test(word)) return place;
  return DO;
}

/** A verb's key as the menu writes it: a capital letter is Shift and the letter. */
export function verbChord(bind: string): string {
  return bind.length === 1 && bind !== bind.toLowerCase() ? `Shift+${bind}` : bind;
}

/**
 * The row's menu: each verb a row in its group, its word with a capital, its key at its right; the verb a click or Enter
 * does (`o`) first. The menu (`shapeMenu`) puts the groups in order and keeps it to twelve rows.
 */
export function verbRows(verbs: readonly Verb[], run: (verb: Verb) => void): VerbMenuRow[] {
  const first = verbs.findIndex((v) => v[0] === 'o');
  const ordered = first > 0 ? [verbs[first]!, ...verbs.slice(0, first), ...verbs.slice(first + 1)] : verbs;
  return ordered.map((verb, i) => {
    const [bind, label] = verb;
    const place = verbPlace(bind, label);
    return {
      command: null,
      title: label.charAt(0).toUpperCase() + label.slice(1),
      chord: verbChord(bind),
      key: `left.verb.${i}`,
      run: () => run(verb),
      group: place.group,
      ...(place.wait === true ? { wait: true } : {}),
    };
  });
}
