// The branches drawn whole: Look, Settings, Clip and Kits, in the drawer from the rail's foot or their commands. Each branch's code stays its own chunk.
import type { AppHandle } from '../app-types.ts';
import { el } from '../frame/dom.ts';
import type { Frame } from '../frame/types.ts';
import { notify } from '../notices/index.ts';
import { onWritten } from '../theme/written.ts';
import { kitOf } from '../kits/registry.ts';
import type { KitContext } from '../kits/context.ts';
import type { Claim } from './page-claim.ts';
import type { ExtraId } from './types.ts';

export interface BranchContext {
  readonly handle: AppHandle;
  /** The kit context: all a branch that is a kit's own reaches the app through. */
  readonly kit: KitContext;
  readonly frame: Frame;
  /** The grey words beside the branch's name in the drawer's head, in place of the page's name. */
  subject(words: string): void;
  /** A strip under the body for a note or a button; empty and not drawn unless filled. */
  readonly foot: HTMLElement;
  /** Runs `cb` when the focused pane's document or focus changes; the branch goes, the subscription goes with it. */
  onPage(cb: () => void): void;
}

export type BranchModule = { mount(body: HTMLElement, ctx: BranchContext): (() => void) | void };

export interface HostedBranch {
  /** The branch's body, kept across the panel's draws. */
  readonly el: HTMLElement;
  readonly foot: HTMLElement;
  /** The words the branch gave for the head, or null: the page's name stands there. */
  subject(): string | null;
  /** Resolves once the branch has mounted; false when it could not be loaded. */
  readonly ready: Promise<boolean>;
  /** Focus to the branch's first control once it is drawn, if `stands` still says the branch is what the reader wants the keys in. */
  focusSoon(stands: Claim): void;
  dispose(): void;
}

function hostBranch(id: ExtraId, handle: AppHandle, frame: Frame, kit: KitContext, renamed: () => void): HostedBranch {
  const root = el('div', 'marxy-l-host');
  const body = el('div', 'marxy-l-host-body');
  const foot = el('div', 'marxy-drawer-foot');
  root.dataset.marxyBranch = id;
  root.append(body);
  const offs: (() => void)[] = [];
  let own: (() => void) | void;
  let gone = false;
  let wanted: Claim | null = null;
  let words: string | null = null;
  const focusNow = (tries = 12): void => {
    if (gone || !wanted?.()) return;
    // A list that holds its own keys (Kits) is one stop, as a field is.
    const first = body.querySelector<HTMLElement>('input, select, textarea, button:not([disabled]), [tabindex="0"]');
    if (first && first.getClientRects().length > 0) {
      wanted = null;
      first.focus({ preventScroll: true });
    } else if (tries > 0) requestAnimationFrame(() => focusNow(tries - 1));
  };
  const ready = kitOf(id).branch!().then(
    (mod) => {
      if (gone) return true;
      try {
        own = mod.mount(body, {
          handle,
          kit,
          frame,
          foot,
          subject(next) {
            if (next === words || gone) return;
            words = next;
            renamed();
          },
          onPage: (cb) => offs.push(frame.onChange(cb)),
        });
      } catch (error) {
        console.warn(`marxy: the ${id} branch could not be drawn`, error);
      }
      focusNow();
      return true;
    },
    (error: unknown) => {
      console.warn(`marxy: the ${id} branch could not be loaded`, error);
      notify({ kind: 'error', text: 'This panel could not be loaded · show it again to try once more.' });
      return false;
    },
  );
  return {
    el: root,
    foot,
    subject: () => words,
    ready,
    focusSoon(stands) {
      wanted = stands;
      focusNow();
    },
    dispose() {
      gone = true;
      for (const off of offs) off();
      own?.();
    },
  };
}

/** A branch in the drawer; Settings keeps the file card under it. `renamed` is called when the branch says other words for the head. */
export function hostExtra(id: ExtraId, handle: AppHandle, frame: Frame, kit: KitContext, renamed: () => void): HostedBranch {
  const hosted = hostBranch(id, handle, frame, kit, renamed);
  if (id === 'clip' || id === 'look') return hosted;
  const card = el('section', 'marxy-card');
  card.dataset.marxyCard = 'now-file';
  hosted.el.append(card);
  let off: (() => void) | void;
  const draw = (): void => {
    void import('../frame/cards/file.ts').then(({ fileShown }) => {
      const pane = handle.panes().focused;
      const path = pane.path() ?? '';
      off?.();
      card.replaceChildren();
      const ctx = { handle, frame, pane, group: 'prose' as const, path };
      if (!fileShown.relevant(ctx)) return;
      const head = el('h3', 'marxy-card-head');
      head.append(el('span', '', fileShown.title(ctx)), el('small', '', fileShown.detail?.(ctx) ?? ''));
      const body = el('div', 'marxy-card-body');
      card.append(head, body);
      off = fileShown.render(body, ctx);
    });
  };
  draw();
  const offWritten = onWritten(draw);
  return {
    ...hosted,
    dispose() {
      offWritten();
      off?.();
      hosted.dispose();
    },
  };
}

