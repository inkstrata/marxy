// What the Notes panel's edit field holds, and how it finds it again. The notes follow their lines and the tray is
// reordered while the field is open, so the edit keeps the note or the piece itself, not a place, and refinds it
// when the notes or the tray change and again on Enter. Pure: the panel supplies the lists.
import type { Note } from '../../notes/anchor.ts';
import type { Piece } from '../../tray/markdown.ts';

const twin = (a: Note, b: Note): boolean => a.text === b.text && a.key === b.key && a.address === b.address;

/**
 * The note in `list` that `held` has become, `prev` being the list it was last seen in (it holds `held`); undefined when gone.
 * The very one first. Else its rank among the notes with its text and key in `prev` is taken in `list`: the follow pass keeps the
 * order and moves twins alike, so nearness to its old line would pick the wrong twin. Else, when its own line was edited in place
 * (a new key) and the list is as long as before, the note at its index with its text.
 */
export function refindNote(list: readonly Note[], held: Note, prev: readonly Note[] = [held]): Note | undefined {
  if (list.includes(held)) return held;
  const rank = Math.max(0, prev.filter((n) => twin(n, held) || n === held).indexOf(held));
  const same = list.filter((n) => twin(n, held));
  if (same[rank]) return same[rank];
  if (same.length > 0 && rank >= same.length) return undefined; // twins were removed: which one is left cannot be told
  const at = prev.indexOf(held);
  const n = at >= 0 && list.length === prev.length ? list[at] : undefined;
  return n !== undefined && n.text === held.text && n.address === held.address ? n : undefined;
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
