// The explorer's glance, as a kit is given it: a read-only look at one file in the Side, opened with the focus kept where it
// was, replaced by the next file the cursor rests on, and taken away so the Side is as it was found: its earlier tab back, or
// one pane again when there was none. A file is the Side's document in the window's one glance tab, opened with the
// `glance` option (document/open-glance.ts): read on rest, read-only, drawn as Read draws it, marked opened by no one. A file kept
// online or named binary is a page of the app's own instead (`marxy:glance:<path>`, explorer/glance-page.ts).
// This module owns the Side while the glance is up; a page asks it through the kit context and reaches no pane.
import type { AppHandle } from '../app-types.ts';
import { fileTypeFor } from '@marxy/core/src/kind/registry.ts';
import { GLANCE_MAX } from '../document/open-glance.ts';
import { glancePageOf } from '../document/page-address.ts';
import { intend } from '../frame/intent.ts';
import { notify } from '../notices/index.ts';
import { glanceAsks } from './glance-asks.ts';
import { sideOwnerOf } from './side.ts';
import { splitRefusal } from '../pane/fit.ts';
import type { AppPanes } from '../pane/index.ts';
import { isProgram } from '../viewers/file.ts';
import { canHandOver, handOver as handTo } from '../files/commands.ts';

/** What the explorer knows of the file it glances at, and the glance would otherwise have to read to learn. */
export interface GlanceAbout {
  /** The facts as one line: kind, size, when it changed. */
  readonly line: string;
  /** The file is kept online: it is never read, and the glance offers to fetch it. */
  readonly onlineOnly: boolean;
  readonly size: number;
}

export interface KitGlance {
  /**
   * Shows `path` in the Side without moving the focus; the Side's own tab is remembered the first time. False when the window
   * has no room beside (nothing was opened, and the reader is told). The last file asked for is the one that stays: a file
   * asked for while another opens waits for it, and is passed over when a later one, or a close, is asked for meanwhile.
   */
  show(path: string, about: GlanceAbout): Promise<boolean>;
  /** Gives the Side back as it was, and the focus to the pane that glanced. Nothing when no glance is up. */
  close(): Promise<void>;
  /** Whether a glance is on screen now (in the Side, or as a sheet). */
  isOpen(): boolean;
  /** Whether the window holds a Side beside the page; when it does not, the glance is a sheet over the page, not a pane. */
  room(): boolean;
  /** Whether the glance now up is the sheet: the page draws it, and nothing was opened in the Side. */
  sheeted(): boolean;
  /** What the explorer said of `path`, when it is the file glanced at now; else null. */
  about(path: string): GlanceAbout | null;
  /** Whether this shell can hand a file to the system that way: what it cannot is not offered. */
  canHandOver(how: 'open' | 'reveal'): boolean;
  /** Hands the glanced file to the system (the click is the asking: the file is marked opened first). Only the file glanced at now. */
  handOver(path: string, how: 'open' | 'reveal'): Promise<void>;
}

export const KIT_GLANCE_KEYS = ['show', 'close', 'isOpen', 'room', 'sheeted', 'about', 'canHandOver', 'handOver'] as const satisfies readonly (keyof KitGlance)[];

type Pane = AppPanes['panes'][number];

interface Up {
  /** The pane that glanced: the explorer's. */
  readonly home: Pane;
  /** The Side's path before the first glance; null when the glance made the Side. */
  readonly earlier: string | null;
}

export function glanceOf(handle: AppHandle): KitGlance {
  let up: Up | null = null;
  /** The window had no room for a Side: the glance is a sheet the page draws, and no pane is touched. */
  let sheet = false;
  const owner = sideOwnerOf(handle);
  /** The file last begun, the address it is opened at and what the explorer said of it: set before its page is opened, which reads it as it draws. */
  let asked: { readonly path: string; readonly about: GlanceAbout; readonly address: string } | null = null;

  /** What the Side may be showing as the glance: the file asked for last, and the one before it while a replacing open is under way. */
  let shownAs: readonly string[] = [];

  /** The pane showing the glance beside `home`, if the window still has one. */
  const sideOf = (u: Up): Pane | null => handle.panes().panes.find((p) => p !== u.home && p.path() !== null && shownAs.includes(p.path()!)) ?? null;

  const current = (): Up | null => {
    if (up && (!handle.panes().panes.includes(up.home) || sideOf(up) === null)) up = null;
    return up;
  };

  /** Shows and closes run one after the other: a rest that follows a rest must see the Side the first one left. */
  const asks = glanceAsks((path) => {
    if (asked?.path !== path) return false;
    const u = current();
    return sheet || (u !== null && sideOf(u)?.path() === asked.address);
  });

  const close = (): Promise<void> => asks.close(async () => {
    const u = current();
    up = null;
    sheet = false;
    asked = null;
    owner.free('glance');
    if (!u) return;
    const panes = handle.panes();
    const side = sideOf(u);
    shownAs = [];
    if (!side) return;
    const address = side.path()!;
    const tabs = handle.frame().tabs;
    if (u.earlier === null) await panes.close(side);
    else {
      const tab = tabs.model.byPath(u.earlier);
      if (tab) await tabs.show(tab.id, { slot: side.slot, alone: true });
      else await panes.openIn(side.slot, u.earlier);
    }
    // The glance's own tab leaves the row once no pane shows it; a real tab of the same file, open before, stays.
    const gone = tabs.model.byPath(address);
    if (gone?.glance && !panes.panes.some((p) => p.path() === address)) {
      tabs.model.remove(gone.id);
      tabs.render();
    }
    if (panes.panes.includes(u.home)) panes.focus(u.home);
  });

  /** The Side's holder while the glance is up: another holder asking for the Side has the glance closed first. */
  const holder = { id: 'glance', give: close };

  return Object.freeze({
    show: (path: string, about: GlanceAbout) => asks.show(path, async () => {
      const panes = handle.panes();
      let u = current();
      if (u === null && (sheet || splitRefusal(panes) !== null)) {
        // One pane in a window too narrow for two: the glance is a sheet, drawn by the page that asked.
        sheet = true;
        asked = { path, about, address: path };
        return true;
      }
      const fresh = u === null;
      // A kit's panel holding the Side gives it back first, so the glance finds the Side as the panel found it.
      if (!u) await owner.take(holder);
      if (!u) {
        const home = panes.focused;
        const side = panes.panes.find((p) => p !== home);
        // The glance borrows the Side and gives it back as found: it never goes over a document with unsaved edits (the open would
        // ask to save or discard them), nor over a pane that holds no file (there is nothing to give back).
        if (side && (side.path() === null || side.content.hasUnsavedChanges())) {
          notify({ kind: 'info', fades: true, text: side.path() === null ? 'The other pane holds no file to give back · open one there first' : 'The other pane has unsaved changes · save or discard them, then glance' });
          owner.free('glance');
          return false;
        }
        u = { home, earlier: side?.path() ?? null };
      }
      const slot = u.home.slot === 0 ? 1 : 0;
      // A file kept online or named binary is not read: its page of the glance's own says so, or draws the card. Any other is
      // the file itself, opened read-only on rest, so it is drawn as Read draws it.
      const plain = about.onlineOnly || fileTypeFor(path).kind === 'binary';
      const address = plain ? glancePageOf(path) : path;
      asked = { path, about, address };
      shownAs = [...shownAs, address];
      const opened = await panes.openIn(slot, address, {
        glance: plain ? undefined : { max: GLANCE_MAX, size: about.size },
        // The tab this lands in is the window's one glance tab, whichever way the window's tabs are set to open.
        onCommitted: () => {
          const pane = panes.panes[slot];
          if (pane) intend(pane.host, address, 'glance');
        },
      });
      if (opened === null) {
        asked = null;
        shownAs = shownAs.slice(0, -1);
        if (fresh) owner.free('glance');
        if (fresh) notify({ kind: 'info', fades: true, text: 'There is no room beside this page for a glance · make the window wider' });
        return false;
      }
      shownAs = [address];
      up = u;
      return true;
    }),

    close,

    isOpen: () => sheet || current() !== null,

    room: () => splitRefusal(handle.panes()) === null,

    sheeted: () => sheet,

    about: (path: string) => (asked !== null && asked.path === path ? asked.about : null),

    canHandOver: (how: 'open' | 'reveal') => canHandOver(handle.shell, how),

    async handOver(path: string, how: 'open' | 'reveal') {
      if ((!sheet && current() === null) || asked?.path !== path) return;
      // A program is never started from here, as the file card never offers to; the reader's click is the asking.
      await handTo(handle.shell, path, how, (text, kind) => notify({ kind, text }), { program: isProgram(path), asked: true });
    },
  });
}
