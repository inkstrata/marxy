// Classifies a debounced watch batch against the open document.
// Structural copy of shell-api's WatchEvent: core cannot import the shell.

import { comparablePath, sameFilePath } from '../index-model/paths.ts';

export type WatchKind = 'modified' | 'created' | 'removed' | 'renamed';

export interface RootWatchEvent {
  readonly kind: WatchKind;
  readonly path: string;
  readonly to?: string;
}

export type OpenDocumentEffect =
  | { readonly action: 'reload' }
  | { readonly action: 'follow'; readonly path: string }
  | { readonly action: 'gone' }
  | { readonly action: 'ignore' };

const rank = { ignore: 0, reload: 1, gone: 2, follow: 3 } as const;

const samePath = sameFilePath;

/** The same spelling, letter for letter: a rename that changes only the case of a name has two. */
const spelledAlike = (a: string, b: string): boolean => comparablePath(a) === comparablePath(b);

function classifyOne(event: RootWatchEvent, openPath: string): OpenDocumentEffect {
  if (event.kind === 'renamed' && samePath(event.path, openPath) && event.to && !spelledAlike(event.to, openPath) && !spelledAlike(event.to, event.path)) {
    return { action: 'follow', path: event.to };
  }
  if (event.kind === 'removed' && samePath(event.path, openPath)) {
    return { action: 'gone' };
  }
  if (event.kind === 'renamed' && (samePath(event.path, openPath) || (event.to !== undefined && samePath(event.to, openPath)))) {
    return { action: 'reload' };
  }
  if ((event.kind === 'modified' || event.kind === 'created') && samePath(event.path, openPath)) {
    return { action: 'reload' };
  }
  return { action: 'ignore' };
}

/**
 * What the open document should do with one debounced batch. Follow beats gone so a move that
 * also looks like a delete is not treated as a loss.
 */
export function effectForOpenDocument(
  events: readonly RootWatchEvent[],
  openPath: string,
): OpenDocumentEffect {
  let effect: OpenDocumentEffect = { action: 'ignore' };
  for (const event of events) {
    const next = classifyOne(event, openPath);
    if (rank[next.action] > rank[effect.action]) effect = next;
  }
  return effect;
}
