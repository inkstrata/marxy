// Look in the drawer: the looks (shelf.ts), previewed on the page and worn by the window. Look is a kit of two places, and
// the dials stand in the Side beside the page (dials.ts); where the window has no room for a Side they stand here, under the
// looks. The branch is given the kit context and nothing else of the app.
import { adoptRuntimeSheet } from '@marxy/theme/src/loader.ts';
import type { BranchContext } from '../../left/host-branch.ts';
import { lookPainter } from '../paint.ts';
import { keyHints, mountDials } from './dials.ts';
import { joinLook } from './kit.ts';
import css from './kit.css?inline';
import { mountShelf, shelfSubject } from './shelf.ts';

export function mount(body: HTMLElement, b: BranchContext): () => void {
  const painter = lookPainter();
  if (!painter) return () => undefined;
  adoptRuntimeSheet(document, 'marxy-look-kit-style', css);
  const { ctx, leave } = joinLook(painter, b.kit);
  const beside = b.kit.side.id() === 'look';
  body.classList.add('marxy-lk');
  b.foot.append(keyHints(['l', 'wear it'], ['n', 'save as new'], ['b', 'before'], ['Esc', 'the page']));
  const shelf = mountShelf(body, ctx, { tab: beside ? 'on' : 'natural' });
  const offDials = beside ? null : mountDials(body, ctx);
  const say = (): void => b.subject(shelfSubject(ctx));
  const off = ctx.onPaint(say);
  say();
  return () => {
    off();
    offDials?.();
    shelf.destroy();
    leave();
  };
}
