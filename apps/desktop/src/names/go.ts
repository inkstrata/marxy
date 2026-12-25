// A link followed to its end, for every page that follows one: opened, chosen from a list when its name could be several
// files, or refused in words. What opening means (this pane, the one beside, the page's own history) is the caller's.
import type { AppHandle } from '../app-types.ts';
import { notify } from '../notices/index.ts';
import { cwdOf } from './marks.ts';
import { followLinkFrom, followNameFrom, openLead, topOver, type Answer, type Names } from './follow.ts';
import { whereOf } from './leads-to.ts';

export type Opening = Extract<Answer, { kind: 'open' }>;

export interface LinkGo {
  /** What was followed: a list to choose from is shown under it. */
  readonly at: Element;
  readonly open: (to: Opening) => void | Promise<void>;
  readonly refuse?: (say: string) => void;
}

/** What following a link comes to, opened in the focused pane, at the line or the heading the link names once it is on screen. */
export const openLanding = (app: Pick<AppHandle, 'open' | 'selection'>, { open, fragment }: Opening): Promise<void> =>
  app.open(open, fragment === undefined ? {} : { onLanded: () => app.selection.land(fragment) });

export async function goToLink(names: Names, doc: string, href: string, go: LinkGo): Promise<void> {
  await goTo(names, await followLinkFrom(names, doc, href), go, (to) => {
    if (to.elsewhere) notify({ kind: 'info', fades: true, text: `Nothing is where that link points · its name leads to one file here, in ${whereOf(to, names.root(doc))}.` });
  });
}

/** The same for a name written in the page's text (`src/app.ts:12`), which points nowhere until it is looked for. */
export async function goToName(names: Names, doc: string, written: string, go: LinkGo): Promise<void> {
  await goTo(names, await followNameFrom(names, doc, written, cwdOf(go.at)), go);
}

async function goTo(names: Names, answer: Answer, go: LinkGo, opening?: (to: Opening) => void): Promise<void> {
  const refuse = go.refuse ?? ((text: string) => void notify({ kind: 'refused', text }));
  if (answer.kind === 'none') return refuse(answer.say);
  if (answer.kind === 'open') {
    opening?.(answer);
    return go.open(answer);
  }
  const { chooseLead } = await import('./choose.ts');
  chooseLead(go.at, answer.name, answer.among, answer.root, async (lead) => {
    const picked = await openLead(names, lead, topOver(names, lead, answer.root), answer.fragment);
    if (picked.kind === 'open') await go.open(picked);
    else if (picked.kind === 'none') refuse(picked.say);
  });
}
