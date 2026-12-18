// The Side's one owner: who holds the Side now. The Side is the window's second column, and two things borrow it and give
// it back: the explorer's glance (context-glance.ts) and a kit's panel (context-side.ts). Each takes it through here, so
// there is one holder at a time: asking for the Side while another holds it makes that one give it back first, in full,
// and only then does the new holder start. One owner for each window, whichever kit context asked for it.
import type { AppHandle } from '../app-types.ts';
import { SIDE_STAND_IN } from '../document/page-address.ts';

export interface SideHolder {
  /** Who holds it: `glance`, or the kit's id. */
  readonly id: string;
  /** Gives the Side back as it was found, and frees it (`free`) when done. Safe when it holds nothing any more. */
  give(): Promise<void>;
}

export interface SideOwner {
  /** Makes `holder` the Side's holder, first having the one that holds it give it back. The same holder asking again changes nothing. */
  take(holder: SideHolder): Promise<void>;
  /** `id` no longer holds the Side (a holder that is not `id` is left alone). */
  free(id: string): void;
  /** The holder `from` is now called `to` (a kit's panel changing for another kit's, the Side staying). */
  rename(from: string, to: string): void;
  /** Who holds it, or null. */
  held(): string | null;
}

/** The address of the page that stands in the Side while a panel has it and no document was beside: it draws nothing. */
export const SIDE_PAGE = SIDE_STAND_IN;

const owners = new WeakMap<object, SideOwner>();

export function sideOwnerOf(handle: AppHandle): SideOwner {
  const known = owners.get(handle);
  if (known) return known;
  let holder: SideHolder | null = null;
  /** Takes run one after the other: a second asker must see the Side the first one left. */
  let queue: Promise<unknown> = Promise.resolve();
  const owner: SideOwner = Object.freeze({
    take(next: SideHolder): Promise<void> {
      const run = queue.then(async () => {
        if (holder && holder.id !== next.id) {
          const previous = holder;
          try {
            await previous.give();
          } catch (e) {
            // A holder that cannot give the Side back must not lock it for the window's life: it is let go, and the reader's ask goes on.
            console.warn(`marxy: ${previous.id} could not give the Side back`, e);
          } finally {
            if (holder === previous) holder = null;
          }
        }
        holder = next;
      });
      queue = run.catch(() => undefined);
      return run;
    },
    free(id: string): void {
      if (holder?.id === id) holder = null;
    },
    rename(from: string, to: string): void {
      if (holder?.id === from) holder = { ...holder, id: to };
    },
    held: () => holder?.id ?? null,
  });
  owners.set(handle, owner);
  return owner;
}
