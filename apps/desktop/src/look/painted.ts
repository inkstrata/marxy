// What the look painter last painted, and the context it reads beyond a pane, for the pop-over, Look's panels and the
// commands to read without loading the painter (which carries a stylesheet).
import { resolve, type LookContext, type LookState, type Resolved } from '@marxy/theme';
import { fitSubjectOf } from '../document/page-address.ts';

const byHost = new WeakMap<HTMLElement, Resolved>();
let windowResolved: Resolved | null = null;

/** What the window's chrome was painted with, or null while the theme paints it. */
export const windowLook = (): Resolved | null => windowResolved;
/** What `host` (a pane's section) was painted with, or null. */
export const paneLook = (host: HTMLElement): Resolved | null => byHost.get(host) ?? null;

export function notePainted(host: HTMLElement | null, r: Resolved | null): void {
  if (host === null) windowResolved = r;
  else if (r === null) byHost.delete(host);
  else byHost.set(host, r);
}

/** The context the engine reads beyond the pane: the system's dark, the hour, more contrast. */
export function lookContext(doc: Document = document): Pick<LookContext, 'systemDark' | 'hour' | 'more'> {
  const view = doc.defaultView;
  return {
    systemDark: view?.matchMedia('(prefers-color-scheme: dark)').matches ?? false,
    hour: new Date().getHours(),
    more: doc.documentElement.getAttribute('data-marxy-contrast') === 'more',
  };
}

type PaneLike = { readonly host: HTMLElement; path(): string | null };

/** What `pane`'s look is resolved from beside the window's own context: Fit's page wears the look of the document it is for. */
export function paneInput(pane: PaneLike): { readonly kind: string | null; readonly path: string; readonly width: number } {
  const path = pane.path() ?? '';
  const of = fitSubjectOf(path) ?? { path, kind: pane.host.getAttribute('data-marxy-kind') };
  return { kind: of.kind, path: of.path, width: pane.host.clientWidth || pane.host.ownerDocument.documentElement.clientWidth };
}

/** What `pane` wears under `state` as the painter resolves it, now rather than at the next paint. */
export function paneResolved(state: LookState, pane: PaneLike): Resolved {
  return resolve(state, { ...lookContext(pane.host.ownerDocument), ...paneInput(pane) });
}

/** The look `pane` wears as the painter resolves it (a rule's, perhaps), else the look in use: what a change acts on. */
export function shownLookId(state: LookState, pane: PaneLike | undefined): string {
  return pane ? paneResolved(state, pane).look.id : state.id;
}
