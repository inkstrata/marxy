// What the left section keeps beside the mod table (mods/registry.ts): where the retired cards went, and the commands of
// the panels read so far.
import type { CardId } from '@marxy/core/src/layout/frame-storage.ts';
import type { Command } from '../commands/registry.ts';
import type { PanelId } from './types.ts';

/** Where each card's content went when the panel of cards was retired. */
export const CARD_PANEL: Readonly<Record<CardId, PanelId>> = {
  reading: 'metadata',
  frontmatter: 'metadata',
  notes: 'metadata',
  facts: 'metadata',
  contents: 'outline',
  section: 'outline',
  links: 'links',
};

const loaded: Command[] = [];

/** The commands of the panels read so far (each panel's `commands()`), joined to the registry by commands/frame.ts. */
export const panelCommands = (): readonly Command[] => loaded;

export function addPanelCommands(list: readonly Command[]): void {
  for (const c of list) if (!loaded.some((x) => x.id === c.id)) loaded.push(c);
}
