// A rail button's menu, right-clicked or focused with the menu key: the button's own press (its key beside it), a kit's
// button taken off the rail, and the way to arrange it. Look's button holds the look's own commands, Settings' the way to
// config.toml. Every row is a verb that exists today; a command's row is left out where its command cannot run now.
import type { AppHandle } from '../app-types.ts';
import type { Command } from '../commands/registry.ts';
import { commandById } from '../frame/branches/run.ts';
import type { ContextMenu } from '../menu/context.ts';
import { notify } from '../notices/index.ts';
import { fullOrder, railToml, toggleOnRail } from '../kits/arrange.ts';
import { kitOn, railNamed, setRail } from '../kits/rail.ts';
import { KITS } from '../kits/registry.ts';
import type { KitDef } from '../kits/types.ts';
import type { MenuGroup, VerbMenuRow } from '../selection/verb-menu.ts';

export interface RailMenuDeps {
  readonly handle: AppHandle;
  /** Shows the kit as a press on its button would, but never shuts what is shown. */
  open(kit: KitDef): void;
  /** Kits, beside the rail. */
  arrange(): void;
}

/** Look's own commands, in the menu's words: the Studio first, then the look at hand. */
const LOOK_ROWS: readonly (readonly [id: string, title: string])[] = [
  ['look.studio', 'Open the Studio'],
  ['look.night', 'Day or night'],
  ['look.bigger', 'Bigger'],
  ['look.smaller', 'Smaller'],
  ['look.reset', 'Reset'],
];

const shown = (id: string): boolean => {
  const kit = (KITS as readonly KitDef[]).find((k) => k.id === id);
  return kit !== undefined && kitOn(kit);
};

/** The button off the rail: on the rail at once, in config.toml's `rail` as Kits writes it. Kits puts it back. */
function takeOff(handle: AppHandle, kit: KitDef): void {
  const next = toggleOnRail(fullOrder(railNamed()), kit.id, shown);
  setRail(next);
  // The writer is Kits' and Settings', read when first needed: it is not part of the launch.
  void import('../theme/live-config.ts').then(async ({ writeAndApply }) => {
    if (await writeAndApply(handle, 'rail', railToml(next), { relayout: false })) notify({ kind: 'done', text: `${kit.name} is off the rail · Arrange the rail… puts it back`, fades: true });
  });
}

export function railButtonMenu(kit: KitDef, deps: RailMenuDeps): ContextMenu {
  const { handle } = deps;
  const keymap = handle.keymap();
  const command = (id: string, title: string, group: MenuGroup = 'do'): VerbMenuRow[] => {
    const c: Command | undefined = commandById(handle, id);
    return c ? [{ command: c, title, chord: keymap.shown(id), group }] : [];
  };
  const item = (title: string, key: string, group: MenuGroup, run: () => void, chord?: string): VerbMenuRow => ({ command: null, title, key, group, run, ...(chord === undefined ? {} : { chord }) });
  const arrange = item('Arrange the rail…', 'rail.arrange', 'view', () => deps.arrange());
  if (kit.id === 'look') return { label: kit.name, rows: [...LOOK_ROWS.flatMap(([id, title]) => command(id, title)), arrange] };
  const rows: VerbMenuRow[] = [
    item('Open', 'rail.open', 'do', () => deps.open(kit), keymap.shown(kit.command)),
    ...(kit.id === 'settings' ? command('config.edit', 'Edit config.toml', 'find') : []),
    ...(kit.rail?.at === 'group' ? [item('Take off the rail', 'rail.off', 'change', () => takeOff(handle, kit))] : []),
    arrange,
  ];
  return { label: kit.name, rows };
}
