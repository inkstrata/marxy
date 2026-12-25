// The kit table: every part of the app with a place in the rail or the drawer, in the rail's order. The rail, its tips,
// the drawer's heads and the commands that show each one are all read from here; their chords are the commands' own
// (commands/frame.ts), a rail button's Alt+N among them. Data, and lazy loaders
// with literal paths so each panel and branch stays its own chunk; nothing here is read at startup but the rows.
// The order of the rows decides two things: the rail's own order (the buttons at `group` top to bottom, then those at
// `foot`), which config.toml's `rail` may replace for the group (kits/rail.ts, which also gives each button its Alt+N),
// and the order the commands are listed in, which is why Clip, with no button, sits between Look and Settings as its
// command always has.
import type { PanelId } from '../left/types.ts';
import { anywhere, forExport, forFileOrSubject, forLinks, forParts, forText, forVersions } from './applies.ts';
import type { KitDef } from './types.ts';

export const KITS = [
  {
    id: 'places',
    applies: anywhere('every folder you read from'),
    name: 'Places',
    line: 'The folders you read from',
    rail: { glyph: 'places', at: 'group' },
    command: 'left.places',
    panel: () => import('../left/panels/places.ts'),
  },
  {
    id: 'metadata',
    applies: forFileOrSubject('an open file'),
    name: 'Metadata',
    line: 'What this file is, and how it is read',
    rail: { glyph: 'metadata', at: 'group', gap: true },
    command: 'left.metadata',
    panel: () => import('../left/panels/metadata.ts'),
  },
  {
    id: 'outline',
    applies: forParts('a file with headings, columns, keys or pages'),
    name: 'Outline',
    line: 'Its headings and parts',
    rail: { glyph: 'outline', at: 'group' },
    command: 'left.outline',
    panel: () => import('../left/panels/outline.ts'),
  },
  {
    id: 'links',
    applies: forLinks('a file with links in it'),
    name: 'Links',
    line: 'Where its links lead, and what points here',
    rail: { glyph: 'links', at: 'group' },
    command: 'left.links',
    panel: () => import('../left/panels/links.ts'),
  },
  {
    id: 'search',
    applies: anywhere('an open file or a place'),
    name: 'Search',
    line: 'Find and replace, in a file or a place',
    rail: { glyph: 'search', at: 'group', gap: true },
    command: 'left.search',
    fieldFirst: true,
    panel: () => import('../left/panels/search.ts'),
  },
  {
    id: 'transforms',
    applies: forText('text you can change'),
    name: 'Transforms',
    line: 'Change the text, staged as a patch',
    rail: { glyph: 'transforms', at: 'group' },
    command: 'left.transforms',
    panel: () => import('../left/panels/transforms.ts'),
  },
  {
    id: 'export',
    applies: forExport('a file, the files ticked in Places, or the tray'),
    name: 'Export',
    line: 'Save it as a page, a PDF or text',
    rail: { glyph: 'export', at: 'group', gap: true },
    command: 'left.export',
    panel: () => import('../left/panels/export.ts'),
  },
  {
    id: 'versions',
    applies: forVersions('a file, saved or not'),
    name: 'Versions',
    line: 'Copies kept before each save',
    rail: { glyph: 'versions', at: 'group' },
    command: 'left.versions',
    page: 'the comparison page',
    panel: () => import('../left/panels/versions.ts'),
  },
  {
    // The first kit built on the kit context alone: its panel is handed no app handle (left/panels/notes.ts).
    id: 'notes',
    applies: anywhere('any file'),
    name: 'Notes',
    line: 'Every note you wrote, and the tray',
    rail: { glyph: 'notes', at: 'group', gap: true },
    command: 'left.notes',
    proposal: 'notes',
    badgeFirst: true,
    panel: () => import('../left/panels/notes.ts'),
  },
  {
    id: 'look',
    applies: anywhere('any file'),
    name: 'Look',
    line: 'Themes, type and measure, on the page you have open',
    rail: { glyph: 'look', at: 'foot' },
    command: 'branch.look',
    title: 'Look: the looks, and the dials beside the page',
    branch: () => import('../look/kit/looks.ts'),
    side: () => import('../look/kit/dials.ts'),
  },
  {
    // No button: Clip is shown by its command alone.
    id: 'clip',
    applies: anywhere('any file'),
    name: 'Clip',
    command: 'branch.clip',
    title: 'Clip (in the drawer)',
    branch: () => import('../frame/branches/clip.ts'),
  },
  {
    // No button either: opened from the rail's right-click, the Line and Settings. It arranges the rail it sits beside.
    id: 'kits',
    applies: anywhere('every kit'),
    name: 'Kits',
    line: 'Every kit, and the rail’s order',
    command: 'branch.kits',
    title: 'Kits: arrange the rail',
    branch: () => import('../frame/branches/kits.ts'),
  },
  {
    id: 'settings',
    applies: anywhere('every setting'),
    name: 'Settings',
    line: 'Every line of config.toml',
    rail: { glyph: 'settings', at: 'foot' },
    command: 'view.settings',
    title: 'Settings',
    global: true,
    branch: () => import('../frame/branches/settings.ts'),
  },
] as const satisfies readonly KitDef[];

type Row = (typeof KITS)[number];
export type KitId = Row['id'];
/** The kits drawn whole in the drawer as a branch: Look, Settings, Clip and Kits. */
export type BranchKitId = Extract<Row, { readonly branch: unknown }>['id'];
type PanelKitId = Extract<Row, { readonly panel: unknown }>['id'];

// The rows with a panel are exactly core's panel ids (the ids a frame.json may name): neither can gain one alone.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const panelsAgree: Same<PanelKitId, PanelId> = true;
void panelsAgree;

const BY_ID: ReadonlyMap<string, KitDef> = new Map(KITS.map((m) => [m.id, m]));

export function kitOf(id: KitId): KitDef {
  return BY_ID.get(id)!;
}

export const kitName = (id: KitId): string => kitOf(id).name;

/** The rows with a button at `at`, in the table's order: the rail's own, before config.toml's `rail` (kits/rail.ts). */
export const railKits = (at: 'group' | 'foot'): readonly KitDef[] => KITS.filter((m: KitDef) => m.rail?.at === at);
