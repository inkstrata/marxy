// Whether a key event may act: the one answer every keydown handler asks before it runs an action, so a held key
// does a one-shot thing once (`docs/keys.md`). A repeat is the held key's later events; only what is reversible or
// only moves (a cursor, an arrow) says it repeats. A bare key also never acts under a stray Ctrl, Alt or Meta: a
// handler for a chord says `modifiers: true`.

export interface ActOptions {
  /** The action only moves or is undone by itself, so a held key may run it again and again. */
  repeats?: boolean;
  /** The handler is for a chord: Ctrl, Alt and Meta are its business, not a reason to stay out. */
  modifiers?: boolean;
}

export type ActEvent = Pick<KeyboardEvent, 'repeat' | 'ctrlKey' | 'altKey' | 'metaKey'>;

export function mayAct(event: ActEvent, options: ActOptions = {}): boolean {
  if (event.repeat && !options.repeats) return false;
  if (!options.modifiers && (event.ctrlKey || event.altKey || event.metaKey)) return false;
  return true;
}
