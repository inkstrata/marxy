// The rail's order: the table's own, or what config.toml's `rail` says (applyAppConfig sets it, at launch and after each
// write). The rail draws from it and draws again when it changes; a button's place in it gives its Alt+N, read by the
// command's key, the rail's tip and the pane chords alike.
import { modOf, railMods, type ModId } from './registry.ts';
import type { ModDef } from './types.ts';

export interface RailItem {
  readonly mod: ModDef;
  /** A rule above it: it starts a group. */
  readonly gap: boolean;
}

/** The ids and gaps config.toml named, already cleaned by the theme's parse; null for the table's own rail. */
let named: readonly string[] | null = null;
const listeners = new Set<() => void>();

function ownRail(): RailItem[] {
  return railMods('group').map((mod, i) => ({ mod, gap: i > 0 && mod.rail?.gap === true }));
}

/** The buttons of the rail's groups, top to bottom. Look and Settings, at its foot, are not among them. */
export function railGroups(): readonly RailItem[] {
  if (named === null) return ownRail();
  const own = new Set(railMods('group').map((m) => m.id));
  const out: RailItem[] = [];
  let gap = false;
  for (const id of named) {
    if (!own.has(id)) {
      // The gap mark, or an id the table no longer has a button for.
      gap = id === '-' && out.length > 0;
      continue;
    }
    out.push({ mod: modOf(id as ModId), gap });
    gap = false;
  }
  return out;
}

/** config.toml's `rail` (null: not said). Changing it redraws the rail and moves the Alt+N chords. */
export function setRail(next: readonly string[] | null): void {
  if (next === named || (next !== null && named !== null && next.length === named.length && next.every((id, i) => id === named![i]))) return;
  named = next === null ? null : [...next];
  for (const cb of [...listeners]) cb();
}

/** `cb` hears each change of the rail's order; returns the off switch. */
export function onRail(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

/** The mod at the rail's `n`th button (from 1), or null. */
export function railNth(n: number): ModDef | null {
  return railGroups()[n - 1]?.mod ?? null;
}

/** `Alt+1` to `Alt+9`, by a button's place in the rail's groups; null past the ninth, at the foot, or off the rail. */
export function railKey(id: string): string | null {
  const i = railGroups().findIndex((item) => item.mod.id === id);
  return i >= 0 && i < 9 ? `Alt+${i + 1}` : null;
}

/** A mod's chord: its own, or the one its place in the rail gives it. */
export const modKey = (m: ModDef): string | undefined => m.key ?? railKey(m.id) ?? undefined;
