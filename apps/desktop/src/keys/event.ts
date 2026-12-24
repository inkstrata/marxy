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

/**
 * Whether a key belongs to an IME composition (the Enter that confirms a candidate, the Escape that cancels it, the arrows
 * that walk the candidates): such a key is the input method's, never a command, so a handler that reads Enter or Escape
 * asks this first and does nothing when it holds. A WebKit window sends the keydown that ends a composition with
 * `isComposing` already false and keyCode 229, so `isComposing` alone lets that one through.
 */
export function composing(event: Pick<KeyboardEvent, 'isComposing' | 'keyCode'>): boolean {
  return event.isComposing || event.keyCode === 229;
}
