// What is done to a page's parsed blocks before any of them is mounted.
import { tellNames } from '../names/written.ts';
import { markBlockDirections } from '../render/direction.ts';
import { stripNonLocalImages } from '../render/images.ts';
import { guardLongRuns } from '../render/long-runs.ts';
import { readParts, type PartsPage } from '../render/parts.ts';

/**
 * What a parsed page gets before it is mounted: each fenced part read on its own, remote images stripped, and a break
 * put in any run of text too long to lay out, a part's reading's text included.
 */
export function prepareParsed(parsed: HTMLElement, file: string, page: PartsPage | null): void {
  if (page) readParts(parsed, page);
  tellNames(parsed);
  guardLongRuns(parsed);
  stripNonLocalImages(parsed, file);
  markBlockDirections(parsed);
}
