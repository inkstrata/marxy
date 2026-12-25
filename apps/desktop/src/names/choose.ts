// A name that could be several files: the reader is given the list, where the name was followed, and picks one.
import { basename } from '@marxy/core';
import { anchorBelow, openMenu } from '../frame/menu.ts';
import { whereOf, type Lead } from './leads-to.ts';

/** More than a menu holds is typed for instead: the Line narrows a name as it is written. */
const MOST = 10;

export function chooseLead(under: Element, name: string, among: readonly Lead[], root: string | null, pick: (lead: Lead) => void | Promise<void>): void {
  const rest = among.length - MOST;
  openMenu(anchorBelow(under), `${name} could be any of ${among.length}`, [
    ...among.slice(0, MOST).map((lead) => ({ title: `${basename(lead.path)}${lead.folder ? '/' : ''}`, detail: whereOf(lead, root), run: () => pick(lead) })),
    ...(rest > 0 ? [{ title: `and ${rest} more`, detail: 'type its name in the Line', note: true }] : []),
  ]);
}
