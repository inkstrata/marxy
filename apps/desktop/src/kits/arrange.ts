// The rail's order as Kits changes it: the whole list `rail` would say, kits switched off included, so switching one on
// again puts it back where it was. Every change here is a new list; nothing is written or drawn. `-` is a rule between
// groups. A rule stays where it is when two buttons trade places, so a group keeps its shape and only its members move.
import { railKits } from './registry.ts';
import type { KitDef } from './types.ts';

export const RULE = '-';

/** The order `rail` names, or the table's own when it names none: every kit with a button in the rail's groups, and its rules. */
export function fullOrder(named: readonly string[] | null): string[] {
  if (named !== null) return [...named];
  const out: string[] = [];
  for (const kit of railKits('group')) {
    if (kit.rail?.gap && out.length > 0) out.push(RULE);
    out.push(kit.id);
  }
  return out;
}

/** No rule at either end, none twice in a row: the form `rail` is read in, so what is written reads back the same. */
export function tidy(order: readonly string[]): string[] {
  const out: string[] = [];
  for (const id of order) {
    if (id === RULE && (out.length === 0 || out[out.length - 1] === RULE)) continue;
    out.push(id);
  }
  while (out[out.length - 1] === RULE) out.pop();
  return out;
}

const kitIndex = (order: readonly string[], id: string, shown: (id: string) => boolean, from: number, step: 1 | -1): number => {
  for (let i = from; i >= 0 && i < order.length; i += step) if (order[i] !== RULE && shown(order[i]!)) return i;
  return -1;
};

/**
 * `id` trades places with the next button shown above (`-1`) or below (`1`); kits switched off, which have no button, are
 * stepped over and keep their places. Null when it is already at that end.
 */
export function moveKit(order: readonly string[], id: string, by: 1 | -1, shown: (id: string) => boolean): string[] | null {
  const at = order.indexOf(id);
  if (at < 0) return null;
  const other = kitIndex(order, id, shown, at + by, by);
  if (other < 0) return null;
  const out = [...order];
  out[at] = out[other]!;
  out[other] = id;
  return out;
}

/** The kit at `id` moved to just before `before` (null: to the end), as a drag drops it. */
export function placeKit(order: readonly string[], id: string, before: string | null): string[] {
  if (id === before) return [...order];
  const out = order.filter((x) => x !== id);
  const at = before === null ? -1 : out.indexOf(before);
  if (at < 0) out.push(id);
  else out.splice(at, 0, id);
  return tidy(out);
}

/** A rule above `id`, or none if it has one. */
export function toggleRule(order: readonly string[], id: string): string[] {
  const at = order.indexOf(id);
  if (at < 0) return [...order];
  const out = [...order];
  if (at > 0 && out[at - 1] === RULE) out.splice(at - 1, 1);
  else out.splice(at, 0, RULE);
  return tidy(out);
}

/** Whether a rule is drawn above `id` in the rail: one comes between it and the button shown before it. */
export function ruleAbove(order: readonly string[], id: string, shown: (id: string) => boolean): boolean {
  const at = order.indexOf(id);
  for (let i = at - 1; i >= 0; i--) {
    if (order[i] === RULE) return kitIndex(order, id, shown, i - 1, -1) >= 0;
    if (shown(order[i]!)) return false;
  }
  return false;
}

/**
 * On the rail, or off it: off takes it out of the list; back on puts it last in the last group shown, after the last button,
 * not behind a kit switched off and the rule before it.
 */
export function toggleOnRail(order: readonly string[], id: string, shown: (id: string) => boolean): string[] {
  if (order.includes(id)) return tidy(order.filter((x) => x !== id));
  const last = kitIndex(order, id, shown, order.length - 1, -1);
  const out = [...order];
  out.splice(last + 1, 0, id);
  return tidy(out);
}

/**
 * How many buttons stand somewhere other than in Marxy's order, or are on the rail only in one of the two: what Settings
 * says of the rail ("3 moved"). Rules alone move nothing.
 */
export function movedCount(named: readonly string[] | null, shown: (id: string) => boolean): number {
  if (named === null) return 0;
  const buttons = (order: readonly string[]): string[] => order.filter((id) => id !== RULE && shown(id));
  const mine = buttons(named);
  const own = buttons(fullOrder(null));
  let n = 0;
  for (const id of new Set([...mine, ...own])) if (mine.indexOf(id) !== own.indexOf(id)) n++;
  return n;
}

/** The order as config.toml's `rail` is written. */
export const railToml = (order: readonly string[]): string => `[${order.map((id) => `"${id}"`).join(', ')}]`;

/** The places a kit takes, in the fixed order Rail, Drawer, Page, Side, Foot, as Kits marks them. */
export const PLACES = [
  ['R', 'Rail'],
  ['D', 'Drawer'],
  ['P', 'Page'],
  ['S', 'Side'],
  ['F', 'Foot'],
] as const;

export function placesOf(kit: KitDef): Set<string> {
  const out = new Set<string>();
  if (kit.rail) out.add('R');
  if (kit.panel || kit.branch) out.add('D');
  if (kit.page) out.add('P');
  if (kit.side) out.add('S');
  return out;
}
