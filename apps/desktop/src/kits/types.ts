// What a row of the kit table says. A kit is a named part of the app that may have a button in the rail and brings a
// panel or a drawer branch, and may have a panel in the Side beside it. A row is data and loads nothing: its code is behind the loaders, read the first
// time it is shown.
import type { ProposalId } from '@marxy/theme';
import type { RailIconName } from '../frame/icons.ts';
import type { BranchModule } from '../left/host-branch.ts';
import type { PanelDef } from '../left/types.ts';
import type { Applies } from './applies.ts';
import type { SidePanelDef } from './context-side.ts';

export interface KitDef {
  readonly id: string;
  /** Its name: the rail button's accessible name, the tip's first line, the drawer's head. */
  readonly name: string;
  /** The rail tip's second line: what the button is for. */
  readonly line?: string;
  /**
   * Its button. `group`: in the rail's groups, where its place gives it `Alt+N`; `foot`: at the rail's foot. `gap`: a rule
   * above it, starting a group. Absent: no button.
   */
  readonly rail?: { readonly glyph: RailIconName; readonly at: 'group' | 'foot'; readonly gap?: boolean };
  /**
   * The proposal that switches it, in Kits (not among Settings' Proposals). Off, the kit has no button, no `Alt+N` and its command does not
   * run; on, it takes its place in the rail as any row does.
   */
  readonly proposal?: ProposalId;
  /**
   * Its panel is read as soon as its button is drawn, not when first shown, so the button's badge is there from the start.
   * For a kit whose badge is the reason to look at it.
   */
  readonly badgeFirst?: boolean;
  /**
   * What it applies to: a check on the focused tab that gives the reason it cannot act (kits/applies.ts), and what it does act
   * on. Where the check gives a reason the drawer draws one line saying so, the command says it in a notice, and the rail button
   * stays, marked, with the reason as its tip.
   */
  readonly applies: Applies;
  /** The command that shows it. */
  readonly command: string;
  /** The command's title in the Line, when it is not "<name>: show the panel". */
  readonly title?: string;
  /** A branch's command runs from a text field or Source too (panels' always do). */
  readonly global?: boolean;
  /** Shown by its key, the keys go to its field (Search). */
  readonly fieldFirst?: boolean;
  /** A panel in the drawer. */
  readonly panel?: () => Promise<{ readonly default: PanelDef<any> }>;
  /**
   * A panel in the Side, read the first time it is shown: drawn in the Side's column in front of a document beside, which
   * comes back when the panel leaves (`kit.side.show`, kits/context-side.ts). For a kit that is a tool opened to work and
   * closed after, never a standing panel.
   */
  readonly side?: () => Promise<{ readonly default: SidePanelDef }>;
  /** A branch drawn whole in the drawer. With a `side`, showing the kit shows both, and the kit closes as one (left/frame.ts). */
  readonly branch?: () => Promise<BranchModule>;
  /** A page of its own it opens, named as Kits names it ("the comparison page"). */
  readonly page?: string;
}
