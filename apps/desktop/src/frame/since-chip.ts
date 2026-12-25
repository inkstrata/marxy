// The word in a pane's head for what another program changed in the file since the reader last saw it: "Changed · 3
// places" while there is something new to see, gone once it is seen. Pressed, it does what the key does (`w`): the marks
// go up, and it says where the reader is ("Changed · 2 of 3"), with the page of two sides beside it.
//
// It never moves the page and is said aloud once, when something is new, not at every rewrite.
import type { AppHandle } from '../app-types.ts';
import type { Since } from '../since/since.ts';
import { NEXT_CHANGE, placeWords } from '../commands/what-changed.ts';
import { commandKeyText } from './branch-info.ts';
import { PLACES_MAX } from '../since/marks.ts';
import { verbKeyLabel } from '../selection/verb-bar.ts';
import { chip, runIn } from './chip.ts';
import type { FramePane } from './types.ts';

export interface SinceChip {
  readonly el: HTMLElement;
  render(): void;
  destroy(): void;
}

/** What the chip says, or null when it has nothing to say: nothing new, or nothing a reader could see. */
export function sinceWords(now: Since | null): string | null {
  if (!now) return null;
  const { places, at, found } = now;
  if (at !== null && places) {
    const place = places[at];
    const what = place?.kind === 'removed' ? ` · ${placeWords(place)}` : '';
    return `Changed · ${(at + 1).toLocaleString('en-US')} of ${places.length.toLocaleString('en-US')}${what}`;
  }
  if (!now.unseen) return null;
  // Not worked out yet, for the first time: nothing is said until it is known to be worth saying.
  if (now.lost === null && found === null && now.working) return null;
  if (found?.whole) return 'Rewritten';
  if (now.lost !== null || !places || found === null) return 'Changed';
  if (places.length === 0) return null;
  // A comparison that ran out of time holds every change, some of them together in one place.
  return `Changed · ${found.exact ? '' : 'about '}${places.length.toLocaleString('en-US')} ${places.length === 1 ? 'place' : 'places'}`;
}

/** The key that does what the button does, drawn on it as the verb bar draws a verb's: here is where it is learnt. */
function keycap(): HTMLElement {
  const el = document.createElement('kbd');
  el.className = 'marxy-kbd';
  el.setAttribute('aria-hidden', 'true');
  return el;
}
function label(cap: HTMLElement, chord: string | undefined): void {
  cap.hidden = chord === undefined;
  cap.textContent = chord === undefined ? '' : verbKeyLabel(chord);
}

export function mountSinceChip(pane: FramePane, handle: AppHandle): SinceChip {
  const { since } = handle.panes();
  const el = document.createElement('span');
  el.className = 'marxy-since';
  const next = chip('changed');
  const dot = document.createElement('i');
  dot.className = 'marxy-head-chip-dot';
  dot.setAttribute('aria-hidden', 'true');
  const words = document.createElement('span');
  const nextKey = keycap();
  next.append(dot, words, nextKey);
  const both = chip('both-sides');
  const bothKey = keycap();
  both.append('Both sides', bothKey);
  // Said to a screen reader and not shown: the chip's own words are a control's, and are not read out as they change.
  const spoken = document.createElement('span');
  spoken.className = 'marxy-since-spoken';
  spoken.setAttribute('aria-live', 'polite');
  el.append(next, both, spoken);

  let said: string | null = null;
  const say = (text: string): void => {
    if (spoken.textContent !== text) spoken.textContent = text;
  };

  function render(): void {
    const path = pane.path();
    const now = path === null ? null : since.of(path);
    const text = sinceWords(now);
    next.hidden = text === null;
    both.hidden = now === null || now.at === null;
    if (text === null) {
      said = null;
      say('');
      return;
    }
    if (words.textContent !== text) words.textContent = text;
    const key = commandKeyText(handle.keymap(), NEXT_CHANGE);
    label(nextKey, handle.keymap().shown(NEXT_CHANGE));
    label(bothKey, handle.keymap().shown('compare.since-reload'));
    const up = now?.at ?? null;
    next.setAttribute('aria-pressed', String(up !== null));
    next.title = up !== null ? `Go to the next change · ${key}, and Esc puts the marks away${(now?.places?.length ?? 0) > PLACES_MAX ? ` · the ${PLACES_MAX} places nearest this one are marked` : ''}` : `Another program changed this file · ${key} shows where`;
    next.setAttribute('aria-label', `${text}. ${up !== null ? 'Go to the next change' : 'Show where'}`);
    both.title = `The file as you last saw it against the file now · ${commandKeyText(handle.keymap(), 'compare.since-reload')}`;
    if (up !== null) {
      const place = now?.places?.[up];
      if (place) say(`Change ${up + 1} of ${now!.places!.length}, ${placeWords(place)}`);
      said = path;
    } else if (said !== path) {
      // Once for what is new, however many rewrites follow before it is looked at.
      said = path;
      say(`Another program changed this file. ${key} shows where`);
    }
  }

  next.addEventListener('click', () => runIn(handle, pane, NEXT_CHANGE));
  both.addEventListener('click', () => runIn(handle, pane, 'compare.since-reload'));
  const off = since.onChange((path) => {
    if (path === pane.path()) render();
  });
  return { el, render, destroy: off };
}
