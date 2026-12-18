// Which chord runs which command, in one place. A command's chords are its `key` and `keys` in the registry
// (`commands/registry.ts`), and nothing else reads those fields: the registry's dispatcher (`commandForKey`, `sequenceFor`
// in palette/commands.ts) reads them through `chordsOf`, and every place that shows a chord asks `shownChord` or the keymap.
// The pane chords (`PANE_CHORDS`, pane/keys.ts) and the Line's (`PALETTE_CHORDS`, palette/chords.ts) say only how a chord is
// heard: a physical key, the capture phase, left to an editor. Which command such a chord runs is asked here, by its spec.
// Pure, but for the registry the app names once (`keymapFrom`), so Node tests build a keymap from any list of commands.
import type { Command } from '../commands/registry.ts';

/** What the keymap reads of a command. */
export type Keyed = Pick<Command, 'id' | 'key' | 'keys' | 'global'>;

/** A command's chords as written, its `key` first. */
export function chordsOf(cmd: Pick<Command, 'key' | 'keys'>): readonly string[] {
  return cmd.key === undefined ? (cmd.keys ?? []) : [cmd.key, ...(cmd.keys ?? [])];
}

/** The chord a command is shown with: its `key`. Its `keys` run it too, unshown (a panel's kept chord beside its Alt+N). */
export function shownChord(cmd: Pick<Command, 'key'>): string | undefined {
  return cmd.key;
}

/**
 * Mod+C is no command's: it runs the selection's default copy verb (`copyDefault`, selection/verbs.ts), whichever that is,
 * and the row of that verb shows it.
 */
export const COPY_CHORD = 'Mod+C';

const MODIFIERS = ['Ctrl', 'Mod', 'Alt', 'Shift'] as const;

/**
 * A spec as the keymap compares it: the modifiers in one order and a letter in capitals, so `Mod+Alt+r` and `Mod+Alt+R` are
 * one chord, as the dispatcher, which matches a letter whatever its case, takes them. `Shift+T` stays apart from `t`.
 */
export function sameChord(spec: string): string {
  return spec
    .split(' ')
    .map((step) => {
      const parts = step.split('+');
      const key = parts.pop()!;
      return [...MODIFIERS.filter((m) => parts.includes(m)), key.length === 1 ? key.toUpperCase() : key].join('+');
    })
    .join(' ');
}

export interface Keymap {
  /** Every chord of the command `id`, its `key` first; none for a command that has none or is not there. */
  chords(id: string): readonly string[];
  /** The chord `id` is shown with (`shownChord`), or undefined. */
  shown(id: string): string | undefined;
  /** The commands that carry `spec`, in the registry's order: the dispatcher tries them in it, and the first whose `when` holds runs. */
  commandsOn(spec: string): readonly string[];
  /**
   * The command a chord heard by its own listener runs (a pane chord, the Line's): the first that carries it. `outsideEditor`
   * for a chord left to an editor: the first that is not an editor's own (a `global` command runs inside one), so Mod+B is
   * the drawer's on the page and Bold's in Source.
   */
  runs(spec: string, outsideEditor?: boolean): string | undefined;
  /** Each chord two or more commands carry, with their ids in the registry's order. */
  shared(): ReadonlyMap<string, readonly string[]>;
}

/** The keymap of `cmds`, as they are now (a rail button's Alt+N is the command's `key`, so it moves with the rail). */
export function keymapOf(cmds: readonly Keyed[]): Keymap {
  const byId = new Map<string, Keyed>();
  const on = new Map<string, Keyed[]>();
  for (const cmd of cmds) {
    if (!byId.has(cmd.id)) byId.set(cmd.id, cmd);
    for (const spec of chordsOf(cmd)) {
      const chord = sameChord(spec);
      const list = on.get(chord);
      if (list === undefined) on.set(chord, [cmd]);
      else if (!list.some((c) => c.id === cmd.id)) list.push(cmd);
    }
  }
  const carrying = (spec: string): readonly Keyed[] => on.get(sameChord(spec)) ?? [];
  return {
    chords: (id) => {
      const cmd = byId.get(id);
      return cmd === undefined ? [] : chordsOf(cmd);
    },
    shown: (id) => {
      const cmd = byId.get(id);
      return cmd === undefined ? undefined : shownChord(cmd);
    },
    commandsOn: (spec) => carrying(spec).map((c) => c.id),
    runs(spec, outsideEditor = false) {
      const list = carrying(spec);
      return ((outsideEditor ? list.find((c) => c.global !== true) : undefined) ?? list[0])?.id;
    },
    shared: () => new Map([...on].filter(([, list]) => list.length > 1).map(([chord, list]) => [chord, list.map((c) => c.id)])),
  };
}

let registry: () => readonly Keyed[] = () => [];

/** Names the registry the app's keymap is read from: the composition root does, once, before anything is drawn (app.ts). */
export function keymapFrom(source: () => readonly Keyed[]): void {
  registry = source;
}

/** The app's keymap, read from the registry as it is now: for a place that shows a chord and knows only its command's id. */
export function keymap(): Keymap {
  return keymapOf(registry());
}
