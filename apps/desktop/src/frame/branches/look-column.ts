// Look › Page › Column: where the reader's column sits in the window. It is config.toml's `column`, the reader's own and not a
// look's, so it is written there as Settings writes it; Offset, the default, takes the line out.
import type { ColumnPlace } from '@marxy/theme';
import type { AppHandle } from '../../app-types.ts';
import { writeAndApply } from '../../theme/live-config.ts';

export function writeColumn(handle: AppHandle, place: ColumnPlace): void {
  void writeAndApply(handle, 'column', place === 'offset' ? null : `"${place}"`);
}
