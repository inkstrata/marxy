// The frame's commands: the fold, the left section (each kit of the rail and the drawer: a panel, Settings and Clip in the
// drawer, Look the Studio), and the window's tabs. Most chords here are heard on the physical key by pane/keys.ts, so they
// work from a Source editor and on any layout; which command each runs is still its `key` here, as the keymap reads it.
import { panelCommands } from '../left/registry.ts';
import type { ExtraId, PanelId } from '../left/types.ts';
import { lineFor } from '../kits/applies.ts';
import { focusAt } from '../left/focus-at.ts';
import { kitOn, railKey } from '../kits/rail.ts';
import { KITS } from '../kits/registry.ts';
import type { KitDef } from '../kits/types.ts';
import { paneChordRunning } from '../pane/keys.ts';
import { notify } from '../notices/index.ts';
import { appHandle } from './app-handle.ts';
import type { Command } from './registry.ts';

const frame = () => appHandle()?.frame() ?? null;
const has = (): boolean => frame() !== null;
/** A kit's command runs while the frame is there and the kit is on (its proposal, when it has one). */
const kitHas = (m: KitDef) => (): boolean => has() && kitOn(m);

/**
 * The kits' chords besides a rail button's Alt+N. A panel keeps the chord of the branch it replaced, run but not shown (its
 * Alt+N is); Look, Clip and Settings, with no place in the rail's groups, have one of their own.
 */
const KIT_CHORDS: Readonly<Record<string, { readonly key?: string; readonly keys?: readonly string[] }>> = {
  'left.places': { keys: ['Mod+Shift+E'] },
  'left.search': { keys: ['Mod+Shift+F'] },
  'left.transforms': { keys: ['Mod+Alt+R'] },
  'left.versions': { keys: ['Mod+Alt+V'] },
  'branch.look': { key: 'Mod+Alt+T' },
  'branch.clip': { key: 'Mod+Alt+C' },
  'view.settings': { key: 'Mod+,' },
};

/** A kit's command's chord: its own, or the one its place in the rail gives it. */
const kitKey = (m: KitDef): string | undefined => KIT_CHORDS[m.command]?.key ?? railKey(m.id) ?? undefined;
const kitKeys = (m: KitDef): { readonly keys?: readonly string[] } => {
  const keys = KIT_CHORDS[m.command]?.keys;
  return keys ? { keys: [...keys] } : {};
};

/** Says, in a notice, why `m` cannot act on the focused tab, and tells the command to stop; false when it can act. */
function refused(m: KitDef): boolean {
  const handle = appHandle();
  const line = handle ? lineFor(m, focusAt(handle)) : null;
  if (line === null) return false;
  notify({ kind: 'refused', text: line });
  return true;
}

function panelCommand(m: KitDef): Command {
  const id = m.id as PanelId;
  return {
    id: m.command,
    title: m.title ?? `${m.name}: show the panel`,
    key: kitKey(m),
    ...kitKeys(m),
    global: true,
    group: 'view',
    when: kitHas(m),
    async run(ctx) {
      ctx.closePalette();
      const left = frame()?.left;
      if (!left) return;
      // Alt and its number again on the panel shown shuts the drawer to the rail, as a press on its icon does; the chords
      // kept from that branch (and the palette) only show it.
      if (left.shown() === id && /^Digit/.test(paneChordRunning()?.code ?? '')) {
        left.toPage();
        frame()?.store.update({ leftMode: 'rail' });
        return;
      }
      if (refused(m)) return;
      left.show(id, m.fieldFirst ? '' : undefined);
    },
  };
}

function branchCommand(m: KitDef): Command {
  return {
    id: m.command,
    title: m.title ?? m.name,
    key: kitKey(m),
    global: m.global === true,
    group: 'view',
    when: has,
    async run(ctx) {
      ctx.closePalette();
      frame()?.left.toggleExtra(m.id as ExtraId);
    },
  };
}

function openCommand(m: KitDef): Command {
  return {
    id: m.command,
    title: m.title ?? m.name,
    key: kitKey(m),
    group: 'view',
    when: has,
    async run(ctx) {
      ctx.closePalette();
      if (refused(m)) return;
      await m.open?.();
    },
  };
}

const ROWS: readonly KitDef[] = KITS;

const row = () => frame()?.tabs ?? null;

export function frameCommands(): readonly Command[] {
  return [
    {
      id: 'view.toggle-workspace',
      title: 'The page alone, or the frame around it',
      key: 'Mod+\\',
      global: true,
      group: 'view',
      when: has,
      async run() {
        frame()?.toggleFold();
      },
    },
    {
      // Esc leaves it too, but only when nothing else wants Esc (frame/frame.ts).
      id: 'view.full-screen',
      title: 'Full screen, or the window again',
      key: 'F11',
      global: true,
      group: 'view',
      when: has,
      async run(ctx) {
        ctx.closePalette();
        await frame()?.fullScreen.toggle();
      },
    },
    {
      id: 'view.toggle-drawer',
      title: 'The left section: open, the rail alone, hidden',
      key: 'Mod+B',
      keys: ['b'],
      group: 'view',
      when: has,
      async run() {
        frame()?.left.cycle();
      },
    },
    {
      // The native menu's View › Panel (Mod+Alt+B): the right-hand panel is gone, and what it held is Metadata's.
      id: 'view.toggle-panel',
      title: 'Show or hide Metadata',
      key: 'Mod+Alt+B',
      group: 'view',
      when: has,
      async run() {
        const left = frame()?.left;
        if (!left) return;
        if (left.shown() !== 'metadata') {
          left.show('metadata');
          return;
        }
        left.toPage();
        frame()?.store.update({ leftMode: 'rail' });
      },
    },
    ...ROWS.filter((m) => m.panel).map(panelCommand),
    ...panelCommands(),
    // Look is the Studio, where the drawer's look branch was; Settings and Clip are branches in the drawer.
    ...ROWS.filter((m) => !m.panel).map((m) => (m.branch ? branchCommand(m) : openCommand(m))),
    {
      id: 'tab.next',
      title: 'Next tab',
      key: 'Ctrl+Tab',
      repeats: true,
      global: true,
      group: 'view',
      when: () => (row()?.model.tabs.length ?? 0) > 1,
      async run() {
        await row()?.cycle(1);
      },
    },
    {
      id: 'tab.previous',
      title: 'Previous tab',
      key: 'Ctrl+Shift+Tab',
      repeats: true,
      global: true,
      group: 'view',
      when: () => (row()?.model.tabs.length ?? 0) > 1,
      async run() {
        await row()?.cycle(-1);
      },
    },
    {
      id: 'tab.close',
      title: 'Close the tab',
      key: 'Alt+W',
      global: true,
      group: 'view',
      when: () => row()?.model.current != null,
      async run() {
        const current = row()?.model.current;
        if (current) await row()?.close(current.id);
      },
    },
    {
      id: 'tab.reopen',
      title: 'Reopen the closed tab',
      key: 'Mod+Shift+T',
      global: true,
      group: 'view',
      when: () => row()?.model.canReopen === true,
      async run() {
        await row()?.reopen();
      },
    },
    // The same steps as page keys, beside the chords.
    {
      id: 'tab.next-page',
      title: 'Next tab',
      key: 'g t',
      group: 'view',
      when: () => (row()?.model.tabs.length ?? 0) > 1,
      async run() {
        await row()?.cycle(1);
      },
    },
    {
      id: 'tab.previous-page',
      title: 'Previous tab',
      key: 'g Shift+T',
      group: 'view',
      when: () => (row()?.model.tabs.length ?? 0) > 1,
      async run() {
        await row()?.cycle(-1);
      },
    },
  ];
}
