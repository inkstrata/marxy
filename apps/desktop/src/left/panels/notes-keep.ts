// What the Notes panel's edit field holds, and how it finds it again. The notes follow their lines and the tray is
// reordered while the field is open, so the edit keeps the note or the piece itself, not a place, and refinds it
// when the notes or the tray change and again on Enter. Pure: the panel supplies the lists.
import type { Note } from '../../notes/anchor.ts';
import type { Piece } from '../../tray/markdown.ts';

/** The note in `list` that `held` has become: the very one, else the one with its text and key nearest its line; undefined when gone. */
export function refindNote(list: readonly Note[], held: Note): Note | undefined {
  if (list.includes(held)) return held;
  let best: Note | undefined;
  for (const n of list) {
    if (n.text !== held.text || n.key !== held.key || n.address !== held.address) continue;
    if (best === undefined || Math.abs(n.l0 - held.l0) < Math.abs(best.l0 - held.l0)) best = n;
  }
  return best;
}

/** The index in `pieces` of the piece `held`: the very one, else one with its file, lines and text nearest `hint`; -1 when gone. */
export function refindPiece(pieces: readonly Piece[], held: Piece, hint: number): number {
  const at = pieces.indexOf(held);
  if (at >= 0) return at;
  let best = -1;
  pieces.forEach((p, i) => {
    if (p.path !== held.path || p.first !== held.first || p.last !== held.last || p.text !== held.text || p.address !== held.address) return;
    if (best < 0 || Math.abs(i - hint) < Math.abs(best - hint)) best = i;
  });
  return best;
}
