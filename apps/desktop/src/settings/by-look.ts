// The rows of Settings that a look sets too: the theme, the variant, the text size and the measure. config.toml's values
// for them reach the page only while the theme paints it, so while a look does, a row says what the look has and where that
// is set, in place of a control that would write a line the page does not show.
import { lookById, merged, type SettingRow, type SettingState } from '@marxy/theme';
import { shownLookId } from '../look/painted.ts';
import { lookState, looksOn } from '../look/store.ts';

export interface SetByLook {
  /** What the look has now, in a few words. */
  readonly now: string;
  /** Whose it is, and what the file's own value waits for. */
  readonly why: string;
}

const MODES = { system: 'As the system', clock: 'Dark by night', day: 'Light', night: 'Dark' } as const;

/** The file's value in words: a range with its unit, a choice by its label. */
export function valueWords(row: SettingRow, value: SettingState['value']): string {
  const c = row.control;
  if (c.kind === 'range' && value !== null) return `${value} ${c.unit}`;
  if (c.kind === 'choice' && value !== null && value !== row.default) return c.options.find((o) => o.value === String(value))?.label ?? String(value);
  return row.defaultLabel;
}

/** What `state`'s row says while a look paints the page of `pane`; null when the row is the file's to set. */
export function setByLook(state: SettingState, pane: Parameters<typeof shownLookId>[1]): SetByLook | null {
  const { row } = state;
  if (row.byLook !== true || !looksOn()) return null;
  const s = lookState();
  const id = shownLookId(s, pane);
  const look = merged(s, id);
  const now =
    row.key === 'theme' ? look.name
    : row.key === 'variant' ? (look.only ? `${look.only === 'night' ? 'Dark' : 'Light'} only` : MODES[s.mode])
    : row.key === 'size' ? `${look.size} px`
    : `${look.measure} characters`;
  const file = state.present ? ` config.toml’s ${valueWords(row, state.value)} is for when a theme does.` : '';
  return { now, why: `The look ${lookById(s, id).name} paints the page and sets this.${file}` };
}
