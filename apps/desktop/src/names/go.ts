// A link followed to its end, for every page that follows one: opened, chosen from a list when its name could be several
// files, or refused in words. What opening means (this pane, the one beside, the page's own history) is the caller's.
import { notify } from '../notices/index.ts';
import { followLinkFrom, openLead, type Answer, type Names } from './follow.ts';
import { whereOf } from './leads-to.ts';

export type Opening = Extract<Answer, { kind: 'open' }>;

export interface LinkGo {
  /** What was followed: a list to choose from is shown under it. */
  readonly at: Element;
  readonly open: (to: Opening) => void | Promise<void>;
  readonly refuse?: (say: string) => void;
}

export async function goToLink(names: Names, doc: string, href: string, go: LinkGo): Promise<void> {
  const refuse = go.refuse ?? ((text: string) => void notify({ kind: 'refused', text }));
  const answer = await followLinkFrom(names, doc, href);
  if (answer.kind === 'none') return refuse(answer.say);
  if (answer.kind === 'open') {
    if (answer.elsewhere) notify({ kind: 'info', fades: true, text: `Nothing is where that link points · its name leads to one file here, in ${whereOf(answer, names.root(doc))}.` });
    return go.open(answer);
  }
  const { chooseLead } = await import('./choose.ts');
  chooseLead(go.at, answer.name, answer.among, answer.root, async (lead) => {
    const picked = await openLead(names, lead, answer.root, answer.fragment);
    if (picked.kind === 'open') await go.open(picked);
    else if (picked.kind === 'none') refuse(picked.say);
  });
}
