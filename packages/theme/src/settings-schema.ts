// The Settings page's schema: every key `config.ts` parses, once, with the category it is drawn under, the
// words a reader might search it by, its control, default, range and coupling rule. Pure: no DOM, no shell. The page draws
// these rows and nothing else, so a setting with no key in config.toml cannot be drawn, and `settings-schema.test.ts` fails
// for a key that `KNOWN_KEYS` lists and no row names (and for a row whose key `config.ts` does not parse).
import { parse } from 'smol-toml';
import { COPY_FORMATS, CHROME_SIZE_MAX, CHROME_SIZE_MIN, KNOWN_KEYS, MEASURE_MAX, MEASURE_MIN, SIZE_MAX, SIZE_MIN, parseConfig, tomlString } from './config.ts';
import type { Config } from './config.ts';
import { PROPOSALS } from './proposals.ts';
import { LOOKS } from './looks.ts';

export type CategoryId = 'general' | 'appearance' | 'reading' | 'source' | 'types' | 'collections' | 'accessibility' | 'privacy' | 'proposals' | 'advanced';

export interface Category {
  readonly id: CategoryId;
  readonly title: string;
  /** One line under the title. */
  readonly blurb: string;
}

/**
 * The categories, in the order they are listed (the card's). A category with no row is not drawn (`drawnCategories`), so
 * Collections waits for a key of `config.toml` that belongs to it: `collection.toml` is a file of its own and is not edited here.
 */
export const CATEGORIES: readonly Category[] = [
  { id: 'general', title: 'General', blurb: 'How Marxy hands things to the rest of your Mac' },
  { id: 'appearance', title: 'Appearance', blurb: 'The theme, the variant and the size of the chrome' },
  { id: 'reading', title: 'Reading', blurb: 'The text size, the measure, where the column sits and the line breaker' },
  { id: 'source', title: 'Source', blurb: 'What the Source editor draws' },
  { id: 'types', title: 'Content types', blurb: 'How folders are read and which tools a kind shows' },
  { id: 'collections', title: 'Collections', blurb: 'The folders Marxy searches' },
  { id: 'accessibility', title: 'Accessibility', blurb: 'Contrast and transparency' },
  { id: 'privacy', title: 'Privacy', blurb: 'What Marxy keeps on this Mac, and what can leave it' },
  { id: 'proposals', title: 'Proposals', blurb: 'Ways of working to try, each on or off' },
  { id: 'advanced', title: 'Advanced', blurb: 'The file itself' },
];

export type SettingValue = boolean | number | string | null;

export interface ChoiceOption {
  /** What is written to config.toml, or '' with `unset` for the option that removes the key. */
  readonly value: string;
  readonly label: string;
  /** Choosing this option removes the key (it is the default): the file then says nothing. */
  readonly unset?: boolean;
}

export type Control =
  | { readonly kind: 'toggle' }
  | { readonly kind: 'choice'; readonly options: readonly ChoiceOption[] }
  | { readonly kind: 'range'; readonly min: number; readonly max: number; readonly step: number; readonly unit: string }
  | { readonly kind: 'text'; readonly placeholder: string }
  /** Tables (`[[kind]]`, `[linux]`): shown with what they hold, edited in config.toml. */
  | { readonly kind: 'table' }
  /** Set in another part of the app (`where`, opened by the command `command`): the row says so and links there. */
  | { readonly kind: 'elsewhere'; readonly where: string; readonly command: string };

export interface Coupling {
  /** The control is disabled, and says `reason`, while `key` has `value` (the effective value). */
  readonly disabledWhen?: { readonly key: string; readonly value: SettingValue; readonly reason: string };
  /** A sentence under the control that is always true of it (a rule that does not switch it off). */
  readonly note?: string;
}

export interface SettingRow {
  /** The key of config.toml, which is also the row's id. */
  readonly key: string;
  readonly category: CategoryId;
  readonly label: string;
  readonly description: string;
  /** Words a reader may search by that the label and description do not hold. */
  readonly words: readonly string[];
  readonly control: Control;
  /** What the key means when it is absent. `null`: the file's kind, the theme or the system decides (`defaultLabel`). */
  readonly default: SettingValue;
  /** The default, said. */
  readonly defaultLabel: string;
  /** The effective value in `config`, as the control shows it. */
  readonly read: (config: Config) => SettingValue;
  readonly coupling?: Coupling;
  /** A look sets this too: while one paints the page the row says what the look has, and nothing is written for the key. */
  readonly byLook?: true;
  /** False for a table: the dot and the reset do not apply, since the key is not one line. */
  readonly resettable: boolean;
}

const yes: ChoiceOption[] = [
  { value: '', label: 'Per file', unset: true },
  { value: 'true', label: 'On' },
  { value: 'false', label: 'Off' },
];

/**
 * The bundled themes, one for each look that names a sheet, in the order Look lists them (`apps/desktop/src/theme/
 * bundled-themes.ts` lists the same, held equal by the page's own test); '' is Ink, the default.
 */
const themeLabel = (l: (typeof LOOKS)[number]): string => (l.partner ? `${l.name} and ${l.partner}` : l.only === 'night' ? `${l.name} (dark only)` : l.name);
export const THEME_OPTIONS: readonly ChoiceOption[] = LOOKS.filter((l) => l.theme).map((l) =>
  l.theme === 'ink' ? { value: '', label: l.name, unset: true } : { value: l.theme!, label: themeLabel(l) },
);

const COPY_LABELS: Readonly<Record<string, string>> = {
  markdown: 'Markdown',
  plain: 'Plain text',
  rich: 'Rich text',
  html: 'HTML',
  slack: 'Slack',
  jira: 'Jira',
  'json-string': 'JSON string',
  quote: 'Quote',
};

export const SETTINGS: readonly SettingRow[] = [
  {
    key: 'external_editor',
    category: 'general',
    label: 'External editor',
    description: 'The command Open in external editor runs. {file} and {line} are replaced; with none set, the system editor opens the file: Notepad on Windows. Set a command here for another editor.',
    words: ['vscode', 'code', 'editor', 'open with', 'command', 'program'],
    control: { kind: 'text', placeholder: 'code --goto {file}:{line}' },
    default: null,
    defaultLabel: 'The system editor',
    read: (c) => c.externalEditor,
    resettable: true,
  },
  {
    key: 'copy_format',
    category: 'general',
    label: 'Copy as, first choice',
    description: 'The Copy as row that comes first and that Return chooses.',
    words: ['clipboard', 'copy', 'paste', 'format', 'markdown'],
    control: { kind: 'choice', options: COPY_FORMATS.map((id) => ({ value: id, label: COPY_LABELS[id] ?? id, ...(id === 'markdown' ? { unset: true } : {}) })) },
    default: 'markdown',
    defaultLabel: 'Markdown',
    read: (c) => c.copyFormat,
    resettable: true,
  },
  {
    key: 'review_changes',
    category: 'general',
    label: 'Read the patch before saving',
    description: 'Save first opens what it would change, as a patch beside the file (R opens it any time); saving from there writes it.',
    words: ['save', 'patch', 'diff', 'review', 'changes', 'unsaved', 'confirm'],
    control: { kind: 'toggle' },
    default: false,
    defaultLabel: 'Off',
    read: (c) => c.reviewChanges,
    resettable: true,
  },
  {
    key: 'theme',
    category: 'appearance',
    label: 'Theme',
    description: 'The look of the page. A theme folder named in config.toml is shown as it is and left alone.',
    words: ['colour', 'color', 'night', 'paper', 'ink', 'dusk', 'sepia', 'fjord', 'polar', 'indigo', 'chalk', 'midnight', 'black', 'ember', 'solarized', 'gruvbox', 'rose', 'pine', 'catppuccin', 'dark', 'palette', 'look'],
    control: { kind: 'choice', options: THEME_OPTIONS },
    default: '',
    defaultLabel: 'Ink',
    // `theme = "ink"` names the default by name: shown as the default's option, not as a folder.
    read: (c) => (c.theme?.trim() === 'ink' ? '' : (c.theme ?? '')),
    byLook: true,
    resettable: true,
  },
  {
    key: 'variant',
    category: 'appearance',
    label: 'Variant',
    description: 'Dark, light, or whichever the system is using.',
    words: ['dark', 'light', 'night', 'paper', 'auto', 'system', 'mode', 'appearance'],
    control: {
      kind: 'choice',
      options: [
        { value: 'dark', label: 'Dark', unset: true },
        { value: 'light', label: 'Light' },
        { value: 'auto', label: 'Follow the system' },
      ],
    },
    default: 'dark',
    defaultLabel: 'Dark',
    read: (c) => c.variant,
    coupling: {
      disabledWhen: { key: 'theme', value: 'fjord', reason: 'Fjord is drawn dark only. Another theme has a light page too.' },
    },
    byLook: true,
    resettable: true,
  },
  {
    key: 'chrome_size',
    category: 'appearance',
    label: 'Interface text size',
    description: 'The size of the text of controls, in pixels. Unset, the theme sets it.',
    words: ['chrome', 'toolbar', 'sidebar', 'buttons', 'ui', 'font', 'larger', 'smaller'],
    control: { kind: 'range', min: CHROME_SIZE_MIN, max: CHROME_SIZE_MAX, step: 1, unit: 'px' },
    default: null,
    defaultLabel: 'set by the theme',
    read: (c) => c.chromeSize,
    resettable: true,
  },
  {
    key: 'rail',
    category: 'appearance',
    label: 'Rail',
    description: 'Its buttons, top to bottom, arranged in Kits beside it. A kit left off the rail keeps its command in the Line.',
    words: ['rail', 'buttons', 'panels', 'order', 'icons', 'alt', 'kits', 'arrange'],
    control: { kind: 'elsewhere', where: 'Kits', command: 'branch.kits' },
    default: null,
    defaultLabel: 'Marxy’s order',
    read: (c) => (c.rail === null ? null : c.rail.join(' ')),
    resettable: true,
  },
  {
    key: 'size',
    category: 'reading',
    label: 'Text size',
    description: 'The size of body text, in pixels. Mod+= and Mod+- change it too.',
    words: ['font', 'zoom', 'larger', 'smaller', 'bigger', 'body', 'type'],
    control: { kind: 'range', min: SIZE_MIN, max: SIZE_MAX, step: 1, unit: 'px' },
    default: 20,
    defaultLabel: '20 px',
    read: (c) => c.size,
    byLook: true,
    resettable: true,
  },
  {
    key: 'measure',
    category: 'reading',
    label: 'Measure',
    description: 'Average characters per line, from 45 to 80. Counted in characters, never in the width of a screen.',
    words: ['line length', 'width', 'column', 'characters', 'narrow', 'wide'],
    control: { kind: 'range', min: MEASURE_MIN, max: MEASURE_MAX, step: 1, unit: 'characters' },
    default: 66,
    defaultLabel: '66 characters',
    read: (c) => c.measure,
    coupling: {
      disabledWhen: { key: 'typeset', value: false, reason: 'Needs Typeset. With Typeset off, Marxy leaves each line to the browser and sets no measure.' },
    },
    byLook: true,
    resettable: true,
  },
  {
    key: 'column',
    category: 'reading',
    label: 'Column',
    description: 'Where the text sits in a pane wider than it. Offset leaves a margin before the text that grows with the room, from 2.5 to 8 em, and gives the rest to margin notes and wide tables and code after it; Left keeps 2.5 em before the text; Centred puts it in the middle. A narrow pane centres it whichever you choose.',
    words: ['margin', 'left', 'centre', 'center', 'centred', 'centered', 'offset', 'align', 'position', 'page', 'layout', 'width'],
    control: {
      kind: 'choice',
      options: [
        { value: 'offset', label: 'Offset', unset: true },
        { value: 'left', label: 'Left' },
        { value: 'centred', label: 'Centred' },
      ],
    },
    default: 'offset',
    defaultLabel: 'Offset',
    read: (c) => c.column,
    resettable: true,
  },
  {
    key: 'typeset',
    category: 'reading',
    label: 'Typeset',
    description: 'Set paragraphs with Marxy’s line breaker (Knuth and Plass), hanging punctuation and the baseline grid. Off leaves line breaking to the browser.',
    words: ['justify', 'line breaking', 'knuth', 'plass', 'ragged', 'hyphenation', 'typography', 'engine'],
    control: { kind: 'toggle' },
    default: true,
    defaultLabel: 'On',
    read: (c) => c.typeset,
    resettable: true,
  },
  {
    key: 'verbs',
    category: 'reading',
    label: 'Single-key verbs',
    description: 'On the page, single keys move a cursor over its parts (j, k, l, h) and act on the part under it (c copies it, e edits it), and a bar at the foot of the pane names the part and its verbs. Off, those keys do nothing and no bar is drawn; the chords stay.',
    words: ['keys', 'keyboard', 'cursor', 'shortcuts', 'vim', 'bar', 'verbs', 'single key', 'j', 'k'],
    control: { kind: 'toggle' },
    default: true,
    defaultLabel: 'On',
    read: (c) => c.verbs,
    resettable: true,
  },
  {
    key: 'line_numbers',
    category: 'source',
    label: 'Line numbers',
    description: 'The gutter of line numbers in Source. Per file: on for code, off for prose.',
    words: ['gutter', 'lines', 'numbers', 'editor'],
    control: { kind: 'choice', options: yes },
    default: null,
    defaultLabel: 'Per file',
    read: (c) => c.lineNumbers ?? null,
    resettable: true,
  },
  {
    key: 'show_whitespace',
    category: 'source',
    label: 'Show whitespace',
    description: 'Draws tabs and trailing spaces faintly in Source. A view only: the file is not changed.',
    words: ['tabs', 'spaces', 'invisible', 'trailing', 'characters', 'editor'],
    control: { kind: 'toggle' },
    default: false,
    defaultLabel: 'Off',
    read: (c) => c.showWhitespace ?? false,
    resettable: true,
  },
  {
    key: 'column_guide',
    category: 'source',
    label: 'Column guide',
    description: 'A hairline at a column in Source. Per file: on for code, off for prose.',
    words: ['ruler', 'margin', 'wrap', '80', 'editorconfig', 'max line length', 'editor'],
    control: { kind: 'choice', options: yes },
    default: null,
    defaultLabel: 'Per file',
    read: (c) => c.columnGuide ?? null,
    coupling: { note: 'The column is 80, or the .editorconfig max_line_length of a file that has one.' },
    resettable: true,
  },
  {
    key: 'kind',
    category: 'types',
    label: 'How folders are read',
    description: 'Rules that read the files under a folder as a kind of document. Added by Always open this folder as; edited in config.toml.',
    words: ['kind', 'folder', 'glob', 'rules', 'transcript', 'report', 'notes', 'detect', 'always open as'],
    control: { kind: 'table' },
    default: null,
    defaultLabel: 'No rules',
    read: (c) => c.kindRules.length,
    resettable: false,
  },
  {
    key: 'contrast',
    category: 'accessibility',
    label: 'Contrast',
    description: 'More contrast draws hairlines and secondary text stronger. System follows the system’s Increase contrast as it changes.',
    words: ['increase contrast', 'high contrast', 'vision', 'hairlines', 'legibility'],
    control: {
      kind: 'choice',
      options: [
        { value: 'system', label: 'System', unset: true },
        { value: 'more', label: 'More' },
        { value: 'normal', label: 'Normal' },
      ],
    },
    default: 'system',
    defaultLabel: 'System',
    read: (c) => c.contrast,
    resettable: true,
  },
  {
    key: 'reduce_transparency',
    category: 'accessibility',
    label: 'Reduce transparency',
    description: 'Draws the find fills and the toolbar and tab fades solid. Marxy does not read the system’s setting.',
    words: ['solid', 'blur', 'translucent', 'fades', 'vision'],
    control: { kind: 'toggle' },
    default: false,
    defaultLabel: 'Off',
    read: (c) => c.reduceTransparency,
    resettable: true,
  },
  {
    key: 'lockdown',
    category: 'privacy',
    label: 'Lockdown',
    description: 'Keeps Marxy to the file it shows: no link is opened, nothing is fetched, no other program is started, and no HTML you allowed is used. A link gives its address to copy, and Reveal still shows a file in its folder. On at once; off from the next start.',
    words: ['lock', 'secure', 'security', 'safe', 'sealed', 'high trust', 'network', 'offline', 'links', 'commands', 'git', 'browser'],
    control: { kind: 'toggle' },
    default: false,
    defaultLabel: 'Off',
    read: (c) => c.lockdown,
    resettable: true,
  },
  {
    key: 'keep_unsaved',
    category: 'privacy',
    label: 'Keep unsaved changes',
    description: 'What you typed and have not saved, in a file or a new document, kept in Marxy’s own folder until you save it or throw it away, so that a crash or a flat battery does not take it. Off keeps none and throws away what is kept, of the documents open now and from an earlier start; what is on screen stays.',
    words: ['draft', 'crash', 'recover', 'autosave', 'backup', 'unsaved', 'lost', 'battery'],
    control: { kind: 'toggle' },
    default: true,
    defaultLabel: 'On',
    read: (c) => c.keepUnsaved,
    resettable: true,
  },
  {
    key: 'versions',
    category: 'privacy',
    label: 'Keep a version before a file is replaced',
    description: 'A byte-exact copy of a file from just before Marxy saves over it or another program changes it, kept in Marxy’s own folder, 20 per file for 30 days. Opening a file keeps nothing. Off keeps no new ones; the ones kept stay until they age out or you clear them.',
    words: ['history', 'snapshots', 'backup', 'local versions', 'undo', 'clear'],
    control: { kind: 'toggle' },
    default: true,
    defaultLabel: 'On',
    read: (c) => c.versions,
    resettable: true,
  },
  {
    key: 'version_copies',
    category: 'privacy',
    label: 'Earlier copies kept of each file',
    description: 'How many copies Versions keeps of one file before the oldest goes. A copy you keep for good never goes, and is not counted out.',
    words: ['versions', 'history', 'backup', 'copies', 'limit', 'how many'],
    control: { kind: 'choice', options: [{ value: '5', label: '5' }, { value: '20', label: '20', unset: true }, { value: '100', label: '100' }] },
    default: '20',
    defaultLabel: '20',
    read: (c) => String(c.versionCopies),
    resettable: true,
  },
  {
    key: 'proposals',
    category: 'proposals',
    label: 'Proposals',
    description: 'Ways of working to try, each on or off. Only the ones that differ from their defaults are written, as one inline table.',
    words: ['minimap', 'glance', 'preview tabs', 'pairs', 'drag', 'inspector', 'character', 'paging', 'space', 'footnotes', 'sets', 'compare', 'table', 'time zone', 'notes panel', 'experiments'],
    control: { kind: 'table' },
    default: null,
    defaultLabel: 'Every proposal at its default',
    read: (c) => PROPOSALS.filter((p) => c.proposals[p.id] !== p.default).map((p) => `${p.id} ${c.proposals[p.id] ? 'on' : 'off'}`).join(', ') || null,
    resettable: true,
  },
  {
    key: 'command',
    category: 'advanced',
    label: 'Your commands',
    description: 'Programs Transform runs over the file or a part when you ask: [[command]] tables with a name and run = ["program", "arg", ...]. Each can do whatever that program does. Edited in config.toml.',
    words: ['command', 'program', 'run', 'fold', 'sort', 'wc', 'jq', 'filter', 'pipe', 'transform', 'shell'],
    control: { kind: 'table' },
    default: null,
    defaultLabel: 'None',
    read: (c) => c.commands.length,
    resettable: false,
  },
  {
    key: 'syntax',
    category: 'appearance',
    label: 'Colour by language',
    description: 'Code in its language’s own colours, the language’s colour on its name, and your own colours for a language: [syntax] and [syntax.rust] keyword = "#c45a22", one line each. Set in Look › By language.',
    words: ['syntax', 'highlight', 'language', 'palette', 'rust', 'python', 'go', 'typescript', 'accent', 'token', 'colours'],
    control: { kind: 'table' },
    default: null,
    defaultLabel: 'Each language in its own colours',
    read: (c) => {
      const yours = Object.values(c.syntax.langs).reduce((n, roles) => n + Object.keys(roles).length, 0);
      const said = [c.syntax.byLanguage ? '' : 'by language off', c.syntax.accent ? '' : 'accent off', yours ? `${yours} of yours` : ''].filter(Boolean).join(', ');
      return said || null;
    },
    resettable: false,
  },
  {
    key: 'linux',
    category: 'advanced',
    label: 'Linux font weight offset',
    description: '[linux] weight_offset replaces the table of weight offsets by WebKitGTK version. Edited in config.toml.',
    words: ['weight', 'webkitgtk', 'font', 'platform'],
    control: { kind: 'table' },
    default: null,
    defaultLabel: 'The table’s',
    read: (c) => c.linuxWeightOffset,
    resettable: false,
  },
];

/** The rows drawn under `category`, in order. */
export function rowsOf(category: CategoryId): readonly SettingRow[] {
  return SETTINGS.filter((r) => r.category === category);
}

/** The categories that have a row, in the card's order: the sidebar of the page. */
export function drawnCategories(): readonly Category[] {
  return CATEGORIES.filter((c) => c.id === 'privacy' || c.id === 'advanced' || rowsOf(c.id).length > 0);
}

export function rowFor(key: string): SettingRow | undefined {
  return SETTINGS.find((r) => r.key === key);
}

/** Keys that have a row, for the test that holds this table equal to `config.ts`. */
export function schemaKeys(): readonly string[] {
  return SETTINGS.map((r) => r.key);
}

/** The keys `config.ts` parses that no row names. Empty when the schema is whole. */
export function missingRows(): readonly string[] {
  const have = new Set(schemaKeys());
  return KNOWN_KEYS.filter((k) => !have.has(k));
}

export interface SettingState {
  readonly row: SettingRow;
  /** The value in force, as the control shows it. */
  readonly value: SettingValue;
  /** The key has a line in config.toml (or a table of that name). */
  readonly present: boolean;
  /** The line says something the key cannot take; the default (or the clamp) is in force. */
  readonly invalid: boolean;
  /** Changed from the default: the dot. A key set to its own default is not changed. */
  readonly changed: boolean;
  /** Why the control is disabled, or null. */
  readonly disabled: string | null;
}

export interface SettingsRead {
  readonly config: Config;
  readonly states: readonly SettingState[];
  readonly unknownKeys: readonly string[];
  readonly warnings: readonly string[];
  /** config.toml is not TOML: the page shows defaults and says to fix the file by hand. */
  readonly unparseable: boolean;
}

function sameValue(raw: unknown, effective: SettingValue): boolean {
  if (raw === undefined) return true;
  if (typeof raw === 'number' && typeof effective === 'number') return raw === effective;
  // A numeric choice (version_copies) is written as a string by the page and may be a bare number by hand.
  if (typeof raw === 'number' && typeof effective === 'string') return String(raw) === effective;
  // A list shown as its words (rail): the same unless the parse dropped or collapsed something the file says.
  if (Array.isArray(raw) && typeof effective === 'string') return raw.join(' ') === effective;
  return raw === effective;
}

/** The state of every row for the bytes of a config.toml. Never throws: an unparseable file reads as the defaults. */
export function readSettings(bytes: Uint8Array, ctx: { readonly home?: string } = {}): SettingsRead {
  const parsed = parseConfig(bytes, ctx);
  const config = parsed.config;
  let raw: Record<string, unknown> = {};
  let unparseable = false;
  const text = new TextDecoder().decode(bytes);
  if (text.trim() !== '') {
    try {
      raw = parse(text) as Record<string, unknown>;
    } catch {
      unparseable = true;
    }
  }
  const states = SETTINGS.map((row): SettingState => {
    const present = Object.prototype.hasOwnProperty.call(raw, row.key);
    const value = row.read(config);
    const isTable = row.control.kind === 'table';
    const invalid = present && !isTable && !sameValue(raw[row.key], row.key === 'theme' ? (config.theme ?? '') : value);
    const atDefault = row.default === null ? value === null : value === row.default;
    const changed = row.resettable && present && (invalid || !atDefault);
    return { row, value, present, invalid, changed, disabled: null };
  });
  const byKey = new Map(states.map((s) => [s.row.key, s]));
  const withCouplings = states.map((s): SettingState => {
    const when = s.row.coupling?.disabledWhen;
    if (!when) return s;
    const other = byKey.get(when.key);
    return other !== undefined && other.value === when.value ? { ...s, disabled: when.reason } : s;
  });
  return { config, states: withCouplings, unknownKeys: parsed.unknownKeys, warnings: parsed.warnings, unparseable };
}

/**
 * The line to write for a control's value: `{ toml }` to set the key, `{ remove: true }` to take its line out (the value is the
 * default, which a file that says nothing already means). `null` for a value the control cannot give (out of range, not a number).
 */
export function writeFor(row: SettingRow, input: string | boolean | number): { readonly toml: string } | { readonly remove: true } | null {
  const c = row.control;
  if (c.kind === 'toggle') {
    if (typeof input !== 'boolean') return null;
    return { toml: String(input) };
  }
  if (c.kind === 'choice') {
    const option = c.options.find((o) => o.value === String(input));
    if (!option) return null;
    if (option.unset) return { remove: true };
    // A choice among booleans (Per file / On / Off) is written bare; the rest are strings.
    return { toml: option.value === 'true' || option.value === 'false' ? option.value : `"${option.value}"` };
  }
  if (c.kind === 'range') {
    const n = typeof input === 'number' ? input : Number(input);
    if (!Number.isFinite(n) || n < c.min || n > c.max) return null;
    return { toml: String(Math.round(n)) };
  }
  if (c.kind === 'text') {
    const text = String(input).trim();
    if (text === '') return { remove: true };
    return { toml: tomlString(text) };
  }
  return null;
}

export interface SearchHit {
  readonly row: SettingRow;
  /** What the query matched in, beyond the label: `key` and `words` are said to the reader ("Matches show_whitespace"). */
  readonly via: 'label' | 'description' | 'words' | 'key' | 'category';
}

const normalise = (s: string): string => s.toLowerCase().replace(/[_\-.]+/g, ' ');

/**
 * Settings that match every word of `query`, in schema order. A word matches in the label, the description, the row's words, the
 * key (`show_whitespace` is found by "show whitespace" or "whitespace") or the category's name. An empty query matches nothing.
 */
export function searchSettings(query: string): readonly SearchHit[] {
  const terms = normalise(query).split(/\s+/).filter(Boolean);
  if (terms.length === 0) return [];
  const hits: SearchHit[] = [];
  for (const row of SETTINGS) {
    const category = CATEGORIES.find((c) => c.id === row.category)!;
    const fields = {
      label: normalise(row.label),
      description: normalise(row.description),
      words: normalise(row.words.join(' ')),
      key: normalise(row.key),
      category: normalise(category.title),
    } as const;
    const order = ['label', 'description', 'words', 'key', 'category'] as const;
    const reasons = terms.map((t) => order.find((f) => fields[f].includes(t)));
    if (reasons.some((r) => r === undefined)) continue;
    // The least obvious place any word was found in is what the row says.
    const via = reasons.reduce<SearchHit['via']>((worst, r) => (order.indexOf(r!) > order.indexOf(worst) ? r! : worst), 'label');
    hits.push({ row, via });
  }
  return hits;
}
