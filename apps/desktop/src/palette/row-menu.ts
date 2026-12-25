// The menu of a row of the Line, by right-click only (over an open dialog the menu key opens nothing, commands/menu.ts):
// a file is the file menu; any other row is what Enter does to it, then its second (beside, or Alt's), in the words the
// Line's foot gives them (line/scopes.ts). The Line is shown modal, and the menu is drawn inside it
// (selection/verb-menu.ts). A row that cannot run gives no rows, so the Line's own menu (its Close) opens instead.
import type { ContextMenu } from '../menu/context.ts';
import type { VerbMenuRow } from '../selection/verb-menu.ts';
import { footHints, type ScopeId } from '../line/scopes.ts';

/** How a row is chosen: the same as Enter, Mod+Enter (beside) and Alt+Enter. */
export interface RowHow {
  readonly beside: boolean;
  readonly alt: boolean;
}

/** A row of the Line, as its menu needs it. */
export interface PaletteRowAsk {
  /** The row's own words: the menu's head. */
  readonly title: string;
  readonly scope: ScopeId;
  /** The file the row is (never a heading or a match in one, whose menu keeps the place); its menu is the file menu. */
  readonly path?: string;
  /** Whether choosing it beside means anything (a document or a match opens there); a command does not. */
  readonly besides: boolean;
  /** Why it cannot run now, when it cannot. */
  readonly why?: string;
  readonly choose: (how: RowHow) => void;
}

const SECOND: Readonly<Record<string, RowHow>> = { 'Mod+Enter': { beside: true, alt: false }, 'Alt+Enter': { beside: false, alt: true } };
const capital = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
/** The foot's word for opening beside is "beside"; a row says it whole, as the file menu does. */
const rowWords = (words: string): string => (words === 'beside' ? 'Open beside' : capital(words));

/**
 * The row's menu. `fileMenu` builds the file menu of a path; the Line closes once a row of it, or of a second menu one
 * opened, has run.
 */
export function paletteRowMenu(ask: PaletteRowAsk, fileMenu: ((path: string) => ContextMenu | null) | null, dismiss: () => void): ContextMenu | undefined {
  if (ask.why !== undefined) return undefined;
  if (ask.path !== undefined && fileMenu) {
    const menu = fileMenu(ask.path);
    if (menu) return { ...menu, ran: dismiss };
  }
  const [first, ...rest] = footHints(ask.scope);
  if (!first) return undefined;
  const rows: VerbMenuRow[] = [{ command: null, title: rowWords(first[1]), chord: first[0], group: 'do', run: () => ask.choose({ beside: false, alt: false }) }];
  for (const [spec, words] of rest) {
    const how = SECOND[spec];
    if (!how || (how.beside && !ask.besides)) continue;
    rows.push({ command: null, title: rowWords(words), chord: spec, group: how.beside ? 'elsewhere' : 'do', run: () => ask.choose(how) });
  }
  return { label: ask.title, rows };
}
