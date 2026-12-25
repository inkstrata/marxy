// The page that shows what was typed when it cannot be put back: each place, the line it stood after, what it replaced and
// what was typed, each in a fence to copy from. It does not guess where the places would go in the file as it is now. The
// page is only a view: the draft stays until the reader throws it away.
import { plural } from '@marxy/core';
import { fenceFor } from '../commands/compare.ts';
import { pageText } from '../document/encoding.ts';
import type { Draft, KeptPlace } from './record.ts';

/** Bytes as the page shows them: one kind of line end, so that a fence is a fence. */
const shown = (bytes: Uint8Array): string => pageText(bytes).replace(/\r\n?/g, '\n');

function fenced(text: string): string {
  const fence = fenceFor(text);
  return `${fence}\n${text}${text.endsWith('\n') ? '' : '\n'}${fence}`;
}

/** The last line with anything on it that stood before the place. */
function lineBefore(place: KeptPlace): string | null {
  const lines = shown(place.lead).split('\n'); // scale: at most `LEAD_BYTES`
  return lines.reverse().find((line) => line.trim() !== '') ?? null;
}

function section(place: KeptPlace, n: number, of: number): string {
  const parts: string[] = [];
  if (of > 1) parts.push(`## Place ${n.toLocaleString('en-GB')} of ${of.toLocaleString('en-GB')}`);
  const before = lineBefore(place);
  const top = place.from === place.lead.length;
  parts.push(before === null ? (top ? 'At the start of the file.' : 'After empty lines.') : `After this line:\n\n${fenced(before)}`);
  const replaced = place.to - place.from;
  if (replaced > 0) {
    const cut = place.was.length < replaced ? `, of which this is the first ${place.was.length.toLocaleString('en-GB')} of ${replaced.toLocaleString('en-GB')} bytes` : '';
    parts.push(`${place.text.length === 0 ? 'You took this out' : 'Instead of this'}${cut}:\n\n${fenced(shown(place.was))}`);
  }
  if (place.text.length > 0) parts.push(`You typed:\n\n${fenced(shown(place.text))}`);
  return parts.join('\n\n');
}

/** `why`: what stopped the changes from going back, as a sentence's middle ("plan.md changed after that"). */
export function typedPage(draft: Pick<Draft, 'places'>, name: string, why: string, when: string): string {
  const heading = `# What you typed in ${name.replace(/[\\`*_[\]<>#]/g, '\\$&')}`;
  const says = `Marxy closed before these changes were saved, and ${why}, so nothing was put into the file. This page is only a view to copy from. What you typed stays in Marxy’s own folder and is offered again at the next start, until you throw it away there.`;
  const count = `${plural(draft.places.length, 'place')}, last typed ${when}.`;
  return `${[heading, says, count, ...draft.places.map((place, i) => section(place, i + 1, draft.places.length))].join('\n\n')}\n`;
}
