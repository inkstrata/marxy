// File, a section of the dials: the look being changed as
// its file, live as the dials move, with Copy, and where the file is kept.
import { LOOKS_DIR, LOOK_FILE_SUFFIX, LOOK_STATE_FILE, toFile } from '@marxy/theme';
import { adoptRuntimeSheet } from '@marxy/theme/src/loader.ts';
import { btn, el } from '../../frame/dom.ts';
import { looksFolder } from '../store.ts';
import type { LookSection } from './context.ts';
import { column } from './controls.ts';
import css from './code-adapts-file.css?inline';

export const mountFile: LookSection = (host, ctx) => {
  adoptRuntimeSheet(document, 'marxy-lk-caf-style', css);

  const text = el('pre', 'marxy-lk-file-text');
  text.setAttribute('aria-label', 'The look as its file');
  text.tabIndex = 0;
  const where = el('p', 'marxy-lk-file-where');
  const copy = btn('marxy-btn', 'Copy', () => void ctx.copy(toFile(ctx.state(), ctx.editId()), `Copied ${ctx.look().name} as a file`));
  const side = column(
    'The look as its file',
    el('p', 'marxy-lk-file-say', 'A look is this file. Colours are not in it: they are worked out from the tone and the ink.'),
    copy,
    where,
  );
  side.classList.add('marxy-lk-file-side');
  host.append(side, text);

  const update = (): void => {
    const body = toFile(ctx.state(), ctx.editId());
    if (text.textContent !== body) text.textContent = body;
    const look = ctx.look();
    const dir = looksFolder();
    const beside = dir ? `beside config.toml, in ${dir}` : 'beside config.toml';
    const next = look.mine
      ? `Kept as ${LOOKS_DIR}/${look.id}${LOOK_FILE_SUFFIX} ${beside}; ${LOOK_STATE_FILE} says which look is in use.`
      : `${look.name} ships with Marxy; your changes to it are kept in ${LOOK_STATE_FILE} ${beside}.`;
    if (where.textContent !== next) where.textContent = next;
  };
  const off = ctx.onPaint(update);
  update();
  return off;
};
