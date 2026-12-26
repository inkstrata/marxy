// The left section's contract: what a panel registers, and what the frame
// gives it. Three builders write panels against this; change it only with the contract file.
import type { LeftPanelId } from '@marxy/core/src/layout/frame-storage.ts';
import type { AppHandle } from '../app-types.ts';
import type { Command } from '../commands/registry.ts';
import type { IconName } from '../frame/icons.ts';
import type { MenuItem } from '../frame/menu.ts';
import type { FramePane } from '../frame/types.ts';
import type { KitContext } from '../kits/context.ts';
import type { ContextMenu } from '../menu/context.ts';
import type { BranchKitId } from '../kits/registry.ts';
import type { Claim } from './page-claim.ts';

export type PanelId = LeftPanelId;
export type PaneView = FramePane;

/** What the drawer can show besides a panel: the kits drawn whole as a branch (Look, Settings, Clip, Kits). */
export type ExtraId = BranchKitId;

export interface HeadButton {
  /** A glyph or a short word, drawn when there is no icon. */
  readonly label: string;
  readonly icon?: IconName;
  readonly title: string;
  /** A button that says whether something is showing: drawn pressed while it is. */
  readonly pressed?: boolean;
  run(e: MouseEvent): void;
}

/**
 * What a kit's panel is given: the kit context (open, say, run, the focused document, the places) and the panel's own
 * part, and no app handle. A panel declared as a kit's (`KitPanelDef`) is handed this and nothing more.
 */
export interface KitPanelContext<S> extends KitContext {
  /** The focused pane and its open document; null when it shows an app page or nothing. */
  pane(): PaneView | null;
  /** The panel's own state, made once by `init`, kept while the window lives. Never persisted by the frame. */
  readonly st: S;
  redraw(): void;
  /** Runs the panel's `light` (its marker moved, nothing rebuilt), when the panel is the one shown. */
  light(): void;
  /** Changes whenever any open document's bytes or reading change: key caches by it. */
  rev(): number;
  /**
   * The panel cursor goes to the row keyed `key` once it is drawn, and the page follows it as on a key move: what `take`
   * (or a draw) uses to keep the Line's result under the cursor. The keys go to the rows, not the field.
   */
  cursorTo(key: string): void;
}

/** What a panel built into the app is given: a kit's panel context and the whole app handle, which a kit's panel never gets. */
export interface PanelContext<S> extends KitPanelContext<S> {
  readonly handle: AppHandle;
}

/** A panel; `C` is the context its calls are given: the app's (`PanelContext`) or a kit's (`KitPanelContext`). */
export interface PanelDef<S = unknown, C extends KitPanelContext<S> = PanelContext<S>> {
  /** Its name, its glyph and its place in the rail are its row in the kit table (kits/registry.ts). */
  readonly id: PanelId;
  /** The panel has a field in `top`; showing the panel with an argument focuses it. */
  readonly field?: boolean;
  /** The foot's words while the keys are not in the panel. */
  readonly rest?: string;
  /** A kit's panel: the frame hands it `KitPanelContext`, with no app handle in it (`KitPanelDef`). */
  readonly kit?: boolean;
  init?(): S;
  /** Grey text beside the name in the head: what the panel is about now (a file name, a folder, a count). */
  subject(ctx: C): string;
  /** At most two icon buttons at the head's right. */
  buttons?(ctx: C): readonly HeadButton[];
  /**
   * The head's own menu, as its ⋯ button opens it, or null when it has none now: a right-click on the head or the empty
   * body opens it too, with the left section's own rows after it.
   */
  menu?(ctx: C): HeadMenu | null;
  /**
   * Called by `left.show(id, arg)`: a query from the Line, a path to reveal. The panel's code may be loaded only now, long
   * after: anything done here to the page in front (a lens) asks `stands` first (page-claim.ts).
   */
  take?(ctx: C, arg: unknown, stands: Claim): void;
  /** Fill `body` (scrolls) and `top` (does not; the field goes here). Runs on every redraw: cheap or cached. */
  render(ctx: C, body: HTMLElement, top: HTMLElement): void;
  /** Cheap update when the page scrolls or the cursor moves: move a marker, never rebuild. */
  light?(ctx: C, body: HTMLElement): void;
  /** Commands the panel adds to the registry (so the Line lists them). */
  commands?(): readonly Command[];
  /**
   * A mark on the panel's rail button for state the reader made (a query's matches, staged changes), never for what a file
   * merely holds. Read on every redraw and page change: only read what the panel already worked out.
   */
  badge?(ctx: C): RailBadge | null;
}

/** A panel head's own menu: what it is for, and its rows. */
export interface HeadMenu {
  readonly label: string;
  readonly items: readonly MenuItem[];
}

/** A kit's panel: its calls are given the kit's context alone, and the frame holds it to that. */
export type KitPanelDef<S = unknown> = PanelDef<S, KitPanelContext<S>> & { readonly kit: true };

export interface RailBadge {
  /** A small number; none draws a dot. */
  readonly text?: string;
  readonly tone?: 'accent' | 'faint' | 'warn';
  /** Joined to the button's accessible name: "Search, 12 matches". */
  readonly say: string;
}

export interface Left {
  register(def: PanelDef<any>): void;
  show(id: PanelId, arg?: unknown, focus?: boolean): void;
  shown(): PanelId | null;
  draw(): void;
}

/** A row's verb: the key as the shell writes it (`'c'`, `'O'`, `'~'`, `'Space'`, `'Alt+ArrowUp'`), its word, its act. */
export type Verb = readonly [bind: string, label: string, run: (e?: Event) => void];

/** The options of `ui.row`. */
export interface RowOptions {
  /** Unique in the panel and stable across redraws: the cursor is restored by it. Needed for any row that acts. */
  readonly k?: string;
  readonly d?: number;
  /** The twisty: '▸' or '▾' (drawn as a chevron), another glyph drawn as it is, or '' to keep its column. */
  readonly tw?: string;
  readonly nm?: string | Node;
  readonly small?: string | Node;
  /** 0..1, a small bar. */
  readonly bar?: number;
  readonly pv?: string;
  readonly as?: string;
  /** `as` in the accent: a guess. */
  readonly g?: boolean;
  /** `as` in the error colour. */
  readonly red?: boolean;
  readonly n?: number | string;
  readonly pre?: Node | null;
  readonly post?: Node | null;
  readonly lines?: readonly (readonly [string, string?])[];
  /** Words among dir, sub, dim, sel, at, open, dirty. */
  readonly cls?: string;
  readonly title?: string;
  run?(e?: RowEvent): void;
  /** The verb bar's word for `run` (default "open"). */
  readonly go?: string;
  enter?(e?: Event): void;
  toggle?(e?: RowEvent): void;
  readonly open?: boolean;
  tick?(e?: Event): void;
  /** The cursor arrived by key: make the page follow. What waits (a file to be read) asks `stands` again before it goes on. */
  at?(stands: Claim): void;
  verbs?(): readonly (Verb | null)[];
  /**
   * The row's menu, in place of one made of its verbs: a file's row gives the file menu (files/menu.ts), whose rows with a
   * key are its `verbs` too. Enter, the foot's "all", a right-click and the menu key open it.
   */
  menu?(): ContextMenu | null;
  /** The key of the row that shows this row's tick, where it is another's: a file's hit ticks its file. Shift J and Shift K tick it once, and go on to the next. */
  readonly tickOf?: string;
  /** The verb bar's name for the row (default: its text). */
  readonly what?: string;
}

/** What a row's act is told: whether it was asked for beside (Shift O, Ctrl or Cmd with a click). */
export interface RowEvent {
  readonly beside?: boolean;
  readonly ctrlKey?: boolean;
  readonly metaKey?: boolean;
  readonly shiftKey?: boolean;
  /** A click's count: 2 for a double click. */
  readonly detail?: number;
}

/** A field's options; `name` keeps focus and caret through a redraw. */
export interface FieldOptions {
  readonly name: string;
  readonly placeholder?: string;
  readonly value?: string;
  readonly mono?: boolean;
  readonly lb?: string;
  readonly right?: Node | null;
  oninput?(v: string): void;
  onenter?(v: string, e: KeyboardEvent): void;
}
