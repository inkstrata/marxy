// The mod table: every part of the app with a place in the rail or the drawer, in the rail's order. The rail, its tips,
// the drawer's heads, the commands that show each one and their chords are all read from here. Data, and lazy loaders
// with literal paths so each panel and branch stays its own chunk; nothing here is read at startup but the rows.
// The order of the rows decides two things: the rail's order (the buttons at `group` top to bottom, which gives each its
// Alt+N, then those at `foot`), and the order the commands are listed in, which is why Clip, with no button, sits between
// Look and Settings as its command always has.
import type { PanelId } from '../left/types.ts';
import type { ModDef } from './types.ts';

export const MODS = [
  {
    id: 'places',
    name: 'Places',
    line: 'The folders you read from',
    rail: { glyph: 'places', at: 'group' },
    command: 'left.places',
    keys: ['Mod+Shift+E'],
    panel: () => import('../left/panels/places.ts'),
  },
  {
    id: 'metadata',
    name: 'Metadata',
    line: 'What this file is, and how it is read',
    rail: { glyph: 'metadata', at: 'group', gap: true },
    command: 'left.metadata',
    panel: () => import('../left/panels/metadata.ts'),
  },
  {
    id: 'outline',
    name: 'Outline',
    line: 'Its headings and parts',
    rail: { glyph: 'outline', at: 'group' },
    command: 'left.outline',
    panel: () => import('../left/panels/outline.ts'),
  },
  {
    id: 'links',
    name: 'Links',
    line: 'Where its links lead, and what points here',
    rail: { glyph: 'links', at: 'group' },
    command: 'left.links',
    panel: () => import('../left/panels/links.ts'),
  },
  {
    id: 'search',
    name: 'Search',
    line: 'Find and replace, in a file or a place',
    rail: { glyph: 'search', at: 'group', gap: true },
    command: 'left.search',
    keys: ['Mod+Shift+F'],
    fieldFirst: true,
    panel: () => import('../left/panels/search.ts'),
  },
  {
    id: 'transforms',
    name: 'Transforms',
    line: 'Change the text, staged as a patch',
    rail: { glyph: 'transforms', at: 'group' },
    command: 'left.transforms',
    keys: ['Mod+Alt+R'],
    panel: () => import('../left/panels/transforms.ts'),
  },
  {
    id: 'export',
    name: 'Export',
    line: 'Save it as a page, a PDF or text',
    rail: { glyph: 'export', at: 'group', gap: true },
    command: 'left.export',
    panel: () => import('../left/panels/export.ts'),
  },
  {
    id: 'versions',
    name: 'Versions',
    line: 'Copies kept before each save',
    rail: { glyph: 'versions', at: 'group' },
    command: 'left.versions',
    keys: ['Mod+Alt+V'],
    panel: () => import('../left/panels/versions.ts'),
  },
  {
    id: 'look',
    name: 'Look',
    line: 'Themes, type and measure, in the Studio',
    rail: { glyph: 'look', at: 'foot' },
    command: 'branch.look',
    title: 'Look: open the Studio',
    key: 'Mod+Alt+T',
    open: () => import('../look/commands.ts').then((m) => m.openStudio()),
  },
  {
    // No button: Clip is shown by its command alone.
    id: 'clip',
    name: 'Clip',
    command: 'branch.clip',
    title: 'Clip (in the drawer)',
    key: 'Mod+Alt+C',
    branch: () => import('../frame/branches/clip.ts'),
  },
  {
    id: 'settings',
    name: 'Settings',
    line: 'Every line of config.toml',
    rail: { glyph: 'settings', at: 'foot' },
    command: 'view.settings',
    title: 'Settings',
    key: 'Mod+,',
    global: true,
    branch: () => import('../frame/branches/settings.ts'),
  },
] as const satisfies readonly ModDef[];

type Row = (typeof MODS)[number];
export type ModId = Row['id'];
/** The mods drawn whole in the drawer as a branch: Settings and Clip. */
export type BranchModId = Extract<Row, { readonly branch: unknown }>['id'];
type PanelModId = Extract<Row, { readonly panel: unknown }>['id'];

// The rows with a panel are exactly core's panel ids (the ids a frame.json may name): neither can gain one alone.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const panelsAgree: Same<PanelModId, PanelId> = true;
void panelsAgree;

const BY_ID: ReadonlyMap<string, ModDef> = new Map(MODS.map((m) => [m.id, m]));

export function modOf(id: ModId): ModDef {
  return BY_ID.get(id)!;
}

export const modName = (id: ModId): string => modOf(id).name;

/** The rows with a button at `at`, top to bottom. */
export const railMods = (at: 'group' | 'foot'): readonly ModDef[] => MODS.filter((m: ModDef) => m.rail?.at === at);

/** `Alt+1` to `Alt+9`, by a button's place in the rail's groups; null past the ninth or off the groups. */
export function railKey(id: string): string | null {
  const i = railMods('group').findIndex((m) => m.id === id);
  return i >= 0 && i < 9 ? `Alt+${i + 1}` : null;
}

/** A mod's chord: its own, or the one its place in the rail gives it. */
export const modKey = (m: ModDef): string | undefined => m.key ?? railKey(m.id) ?? undefined;
