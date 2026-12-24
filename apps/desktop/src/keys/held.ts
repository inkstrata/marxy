// A hold that outlives what it began: Enter held on a file opens it once, but the held key goes on repeating, and
// the repeats land on whatever takes focus next (Source after the file opens, where they would type newlines).
// An open that a key press started takes that press with it: `carryHold` swallows the key's later repeats, on
// whatever has focus, until the key is released (or the window loses focus, or another key is pressed). It is the
// one place a held key is followed past the handler that heard it (`docs/keys.md`).

/** Where the carried hold ends: the last one's controller, so a second carry replaces the first. */
let ending: AbortController | undefined;

/** Take over the key press `event` (the first press of a held key, not a repeat) until its release. */
export function carryHold(event: Pick<KeyboardEvent, 'key' | 'repeat'>): void {
  ending?.abort();
  ending = undefined;
  if (event.repeat) return;
  const { key } = event;
  const own = new AbortController();
  ending = own;
  const end = (): void => {
    own.abort();
    if (ending === own) ending = undefined;
  };
  const { signal } = own;
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.key !== key) return end();
      if (!e.repeat) return end();
      e.preventDefault();
      e.stopImmediatePropagation();
    },
    { capture: true, signal },
  );
  window.addEventListener('keyup', (e) => { if (e.key === key) end(); }, { capture: true, signal });
  // Only the window's own blur (a focus change inside the page also reaches here in the capture phase).
  window.addEventListener('blur', (e) => { if (e.target === window) end(); }, { capture: true, signal });
}
