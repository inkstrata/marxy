// GitHub-compatible heading ids for anchor links (github-slugger 2.0.0 algorithm, ISC; vendored).

import type { Document, Heading, Inline, Node } from '../contracts/ast.ts';
import { CLOBBERING_IDENTIFIER_NAMES, DEFAULT_POLICY } from '../sanitize/policy.ts';

/** Character class stripped before slugging (github-slugger `regex.js`, generated). */
const SLUG_STRIP =
  /[\0-\x1F!-,\.\/:-@\[-\^`\{-\xA9\xAB-\xB4\xB6-\xB9\xBB-\xBF\xD7\xF7\u02C2-\u02C5\u02D2-\u02DF\u02E5-\u02EB\u02ED\u02EF-\u02FF\u0375\u0378\u0379\u037E\u0380-\u0385\u0387\u038B\u038D\u03A2\u03F6\u0482\u0530\u0557\u0558\u055A-\u055F\u0589-\u0590\u05BE\u05C0\u05C3\u05C6\u05C8-\u05CF\u05EB-\u05EE\u05F3-\u060F\u061B-\u061F\u066A-\u066D\u06D4\u06DD\u06DE\u06E9\u06FD\u06FE\u0700-\u070F\u074B\u074C\u07B2-\u07BF\u07F6-\u07F9\u07FB\u07FC\u07FE\u07FF\u082E-\u083F\u085C-\u085F\u086B-\u089F\u08B5\u08C8-\u08D2\u08E2\u0964\u0965\u0970\u0984\u098D\u098E\u0991\u0992\u09A9\u09B1\u09B3-\u09B5\u09BA\u09BB\u09C5\u09C6\u09C9\u09CA\u09CF-\u09D6\u09D8-\u09DB\u09DE\u09E4\u09E5\u09F2-\u09FB\u09FD\u09FF\u0A00\u0A04\u0A0B-\u0A0E\u0A11\u0A12\u0A29\u0A31\u0A34\u0A37\u0A3A\u0A3B\u0A3D\u0A43-\u0A46\u0A49\u0A4A\u0A4E-\u0A50\u0A52-\u0A58\u0A5D\u0A5F-\u0A65\u0A76-\u0A80\u0A84\u0A8E\u0A92\u0AA9\u0AB1\u0AB4\u0ABA\u0ABB\u0AC6\u0ACA\u0ACE\u0ACF\u0AD1-\u0ADF\u0AE4\u0AE5\u0AF0-\u0AF8\u0B00\u0B04\u0B0D\u0B0E\u0B11\u0B12\u0B29\u0B31\u0B34\u0B3A\u0B3B\u0B45\u0B46\u0B49\u0B4A\u0B4E-\u0B54\u0B58-\u0B5B\u0B5E\u0B64\u0B65\u0B70\u0B72-\u0B81\u0B84\u0B8B-\u0B8D\u0B91\u0B96-\u0B98\u0B9B\u0B9D\u0BA0-\u0BA2\u0BA5-\u0BA7\u0BAB-\u0BAD\u0BBA-\u0BBD\u0BC3-\u0BC5\u0BC9\u0BCE\u0BCF\u0BD1-\u0BD6\u0BD8-\u0BE5\u0BF0-\u0BFF\u0C0D\u0C11\u0C29\u0C3A-\u0C3C\u0C45\u0C49\u0C4E-\u0C54\u0C57\u0C5B-\u0C5F\u0C64\u0C65\u0C70-\u0C7F\u0C84\u0C8D\u0C91\u0CA9\u0CB4\u0CBA\u0CBB\u0CC5\u0CC9\u0CCE-\u0CD4\u0CD7-\u0CDD\u0CDF\u0CE4\u0CE5\u0CF0\u0CF3-\u0CFF\u0D0D\u0D11\u0D45\u0D49\u0D4F-\u0D53\u0D58-\u0D5E\u0D64\u0D65\u0D70-\u0D79\u0D80\u0D84\u0D97-\u0D99\u0DB2\u0DBC\u0DBE\u0DBF\u0DC7-\u0DC9\u0DCB-\u0DCE\u0DD5\u0DD7\u0DE0-\u0DE5\u0DF0\u0DF1\u0DF4-\u0E00\u0E3B-\u0E3F\u0E4F\u0E5A-\u0E80\u0E83\u0E85\u0E8B\u0EA4\u0EA6\u0EBE\u0EBF\u0EC5\u0EC7\u0ECE\u0ECF\u0EDA\u0EDB\u0EE0-\u0EFF\u0F01-\u0F17\u0F1A-\u0F1F\u0F2A-\u0F34\u0F36\u0F38\u0F3A-\u0F3D\u0F48\u0F6D-\u0F70\u0F85\u0F98\u0FBD-\u0FC5\u0FC7-\u0FFF\u104A-\u104F\u109E\u109F\u10C6\u10C8-\u10CC\u10CE\u10CF\u10FB\u1249\u124E\u124F\u1257\u1259\u125E\u125F\u1289\u128E\u128F\u12B1\u12B6\u12B7\u12BF\u12C1\u12C6\u12C7\u12D7\u1311\u1316\u1317\u135B\u135C\u1360-\u137F\u1390-\u139F\u13F6\u13F7\u13FE-\u1400\u166D\u166E\u1680\u169B-\u169F\u16EB-\u16ED\u16F9-\u16FF\u170D\u1715-\u171F\u1735-\u173F\u1754-\u175F\u176D\u1771\u1774-\u177F\u17D4-\u17D6\u17D8-\u17DB\u17DE\u17DF\u17EA-\u180A\u180E\u180F\u181A-\u181F\u1879-\u187F\u18AB-\u18AF\u18F6-\u18FF\u191F\u192C-\u192F\u193C-\u1945\u196E\u196F\u1975-\u197F\u19AC-\u19AF\u19CA-\u19CF\u19DA-\u19FF\u1A1C-\u1A1F\u1A5F\u1A7D\u1A7E\u1A8A-\u1A8F\u1A9A-\u1AA6\u1AA8-\u1AAF\u1AC1-\u1AFF\u1B4C-\u1B4F\u1B5A-\u1B6A\u1B74-\u1B7F\u1BF4-\u1BFF\u1C38-\u1C3F\u1C4A-\u1C4C\u1C7E\u1C7F\u1C89-\u1C8F\u1CBB\u1CBC\u1CC0-\u1CCF\u1CD3\u1CFB-\u1CFF\u1DFA\u1F16\u1F17\u1F1E\u1F1F\u1F46\u1F47\u1F4E\u1F4F\u1F58\u1F5A\u1F5C\u1F5E\u1F7E\u1F7F\u1FB5\u1FBD\u1FBF-\u1FC1\u1FC5\u1FCD-\u1FCF\u1FD4\u1FD5\u1FDC-\u1FDF\u1FED-\u1FF1\u1FF5\u1FFD-\u203E\u2041-\u2053\u2055-\u2070\u2072-\u207E\u2080-\u208F\u209D-\u20CF\u20F1-\u2101\u2103-\u2106\u2108\u2109\u2114\u2116-\u2118\u211E-\u2123\u2125\u2127\u2129\u212E\u213A\u213B\u2140-\u2144\u214A-\u214D\u214F-\u215F\u2189-\u24B5\u24EA-\u2BFF\u2C2F\u2C5F\u2CE5-\u2CEA\u2CF4-\u2CFF\u2D26\u2D28-\u2D2C\u2D2E\u2D2F\u2D68-\u2D6E\u2D70-\u2D7E\u2D97-\u2D9F\u2DA7\u2DAF\u2DB7\u2DBF\u2DC7\u2DCF\u2DD7\u2DDF\u2E00-\u2E2E\u2E30-\u3004\u3008-\u3020\u3030\u3036\u3037\u303D-\u3040\u3097\u3098\u309B\u309C\u30A0\u30FB\u3100-\u3104\u3130\u318F-\u319F\u31C0-\u31EF\u3200-\u33FF\u4DC0-\u4DFF\u9FFD-\u9FFF\uA48D-\uA4CF\uA4FE\uA4FF\uA60D-\uA60F\uA62C-\uA63F\uA673\uA67E\uA6F2-\uA716\uA720\uA721\uA789\uA78A\uA7C0\uA7C1\uA7CB-\uA7F4\uA828-\uA82B\uA82D-\uA83F\uA874-\uA87F\uA8C6-\uA8CF\uA8DA-\uA8DF\uA8F8-\uA8FA\uA8FC\uA92E\uA92F\uA954-\uA95F\uA97D-\uA97F\uA9C1-\uA9CE\uA9DA-\uA9DF\uA9FF\uAA37-\uAA3F\uAA4E\uAA4F\uAA5A-\uAA5F\uAA77-\uAA79\uAAC3-\uAADA\uAADE\uAADF\uAAF0\uAAF1\uAAF7-\uAB00\uAB07\uAB08\uAB0F\uAB10\uAB17-\uAB1F\uAB27\uAB2F\uAB5B\uAB6A-\uAB6F\uABEB\uABEE\uABEF\uABFA-\uABFF\uD7A4-\uD7AF\uD7C7-\uD7CA\uD7FC-\uD7FF\uE000-\uF8FF\uFA6E\uFA6F\uFADA-\uFAFF\uFB07-\uFB12\uFB18-\uFB1C\uFB29\uFB37\uFB3D\uFB3F\uFB42\uFB45\uFBB2-\uFBD2\uFD3E-\uFD4F\uFD90\uFD91\uFDC8-\uFDEF\uFDFC-\uFDFF\uFE10-\uFE1F\uFE30-\uFE32\uFE35-\uFE4C\uFE50-\uFE6F\uFE75\uFEFD-\uFF0F\uFF1A-\uFF20\uFF3B-\uFF3E\uFF40\uFF5B-\uFF65\uFFBF-\uFFC1\uFFC8\uFFC9\uFFD0\uFFD1\uFFD8\uFFD9\uFFDD-\uFFFF]/g;

const AUTHORED_ID = /\s*\{#([^\s}]+)\}\s*$/;

/**
 * Whether an id the document chose would take one the page reserves: the `marxy-` ids (a footnote's `marxy-fn-1`) or a
 * name that shadows a global by named access. The renderer's own ids pass the sanitizer unchecked, so they are checked here.
 */
function reservedId(id: string): boolean {
  const lower = id.toLowerCase();
  return lower.startsWith(DEFAULT_POLICY.reservedIdPrefix ?? 'marxy-') || CLOBBERING_IDENTIFIER_NAMES.has(lower);
}

function slugBase(value: string): string {
  return value.toLowerCase().replace(SLUG_STRIP, '').replace(/ /g, '-');
}

/** Tracks duplicate slugs with `-1`, `-2`, … suffixes (github-slugger `BananaSlug`). */
export class HeadingIdSlugger {
  private occurrences: Record<string, number> = Object.create(null) as Record<string, number>;

  reset(): void {
    this.occurrences = Object.create(null) as Record<string, number>;
  }

  slug(value: string): string {
    const slug = slugBase(value);
    // GitHub's own prefix for the ids it gives a document's headings.
    const base = reservedId(slug) ? `user-content-${slug}` : slug;
    let result = base;
    const original = result;
    while (Object.prototype.hasOwnProperty.call(this.occurrences, result)) {
      this.occurrences[original] = (this.occurrences[original] ?? 0) + 1;
      result = `${original}-${this.occurrences[original]}`;
    }
    this.occurrences[result] = 0;
    return result;
  }
}

function visibleText(nodes: readonly Inline[]): string {
  const parts: string[] = [];
  const walk = (list: readonly Inline[]): void => {
    for (const node of list) {
      switch (node.type) {
        case 'text':
        case 'code':
          parts.push(node.value);
          break;
        case 'emphasis':
        case 'strong':
        case 'strikethrough':
        case 'link':
          walk(node.children);
          break;
        case 'softBreak':
        case 'hardBreak':
          parts.push(' ');
          break;
        default:
          break;
      }
    }
  };
  walk(nodes);
  return parts.join('').replace(/\s+/g, ' ').trim();
}

/** Pandoc/GitHub `{#id}` suffix on the heading's visible text, if present. */
export function authoredHeadingId(nodes: readonly Inline[]): string | undefined {
  const text = visibleText(nodes);
  const match = AUTHORED_ID.exec(text);
  return match?.[1];
}

function headingLabel(nodes: readonly Inline[]): string {
  const text = visibleText(nodes);
  return text.replace(AUTHORED_ID, '').trim();
}

function headingsInOrder(node: Node, out: Heading[]): void {
  if (node.type === 'heading') out.push(node);
  for (const child of node.children ?? []) headingsInOrder(child, out);
}

/** Assigns a document-unique `id` to every heading in tree order. */
export function headingIdsForDocument(document: Document): Map<string, string> {
  const slugger = new HeadingIdSlugger();
  const ids = new Map<string, string>();
  const headings: Heading[] = [];
  for (const block of document.children) headingsInOrder(block, headings);
  for (const heading of headings) {
    const authored = authoredHeadingId(heading.children);
    const id = authored !== undefined && !reservedId(authored) ? authored : slugger.slug(headingLabel(heading.children));
    ids.set(`${heading.src.start}-${heading.src.end}`, id);
  }
  return ids;
}

/** The id a link's fragment names: without its `#`, percent-decoded once (as written when it does not decode). */
export function fragmentId(fragment: string): string {
  const written = fragment.startsWith('#') ? fragment.slice(1) : fragment;
  try {
    return decodeURIComponent(written);
  } catch {
    return written;
  }
}

/** Where the heading with each id starts, by its byte: the ids the page gives (`headingIdsForDocument`), the first heading for an id two share. */
export function headingStartsById(document: Document): Map<string, number> {
  const starts = new Map<string, number>();
  for (const [range, id] of headingIdsForDocument(document)) {
    if (!starts.has(id)) starts.set(id, Number(range.slice(0, range.indexOf('-'))));
  }
  return starts;
}

/**
 * The ids a link's fragment may name, best first: as written, the form the page writes a name that would clobber a DOM
 * name (`user-content-`), and the same two lowercased (`#Setup` for `# Setup`, whose id is `setup`). A fragment copied
 * from a GitHub page carries that prefix already (`#user-content-setup`), so the name without it is tried last. The
 * prefixed form of a plain `x` also finds a heading literally named `user-content-x` when no `x` exists: a harmless
 * fallback GitHub does not make.
 */
export function fragmentIdCandidates(fragment: string): string[] {
  const id = fragmentId(fragment);
  const lower = id.toLowerCase();
  const bare = id.startsWith(CLOBBER_PREFIX) ? id.slice(CLOBBER_PREFIX.length) : '';
  const all = [id, `${CLOBBER_PREFIX}${id}`, lower, `${CLOBBER_PREFIX}${lower}`, bare, bare.toLowerCase()];
  return [...new Set(all)].filter((c) => c !== '' && c !== CLOBBER_PREFIX);
}

const CLOBBER_PREFIX = 'user-content-';

/** The heading a fragment names, with the id the page gives it: the first of `fragmentIdCandidates` that `starts` has. */
export function headingForFragment(starts: ReadonlyMap<string, number>, fragment: string): { readonly id: string; readonly start: number } | undefined {
  for (const id of fragmentIdCandidates(fragment)) {
    const start = starts.get(id);
    if (start !== undefined) return { id, start };
  }
  return undefined;
}

/** The line a fragment cites (`L12`, `L12-L20`, `L12-20`), or undefined: `L2-cache` is a heading id, not a line. */
export function lineFragment(fragment: string): number | undefined {
  const m = /^L(\d+)(?:-L?\d+)?$/.exec(fragment.startsWith('#') ? fragment.slice(1) : fragment);
  return m ? Number(m[1]) : undefined;
}

/**
 * Where a link's fragment lands: a cited line (`L12`) at the byte `lineByte` gives for it, as the Links panel goes,
 * else the heading it names (with the id the page gives it), else nowhere.
 */
export function fragmentLanding(
  starts: ReadonlyMap<string, number>,
  fragment: string,
  lineByte: (line: number) => number,
): { readonly kind: 'line'; readonly start: number } | { readonly kind: 'heading'; readonly id: string; readonly start: number } | undefined {
  const line = lineFragment(fragment);
  if (line !== undefined) return { kind: 'line', start: lineByte(line) };
  const hit = headingForFragment(starts, fragment);
  return hit === undefined ? undefined : { kind: 'heading', ...hit };
}

/**
 * The heading `fragment` names in the first part of a document (`parseFirstPart`), when nothing below the part can change
 * that; undefined when it must be asked of the whole. Ids are given in order, so a heading below takes none from one above;
 * but one further down may fit the fragment better than any id here that is not the fragment as written, and a bracket in
 * a heading may be a link whose definition is still to come, which changes that heading's id and those counted after it.
 */
export function headingInPart(part: Document, bytes: Uint8Array, fragment: string): { readonly id: string; readonly start: number } | undefined {
  const want = fragmentId(fragment);
  for (const [range, id] of headingIdsForDocument(part)) {
    const dash = range.indexOf('-');
    const start = Number(range.slice(0, dash));
    if (bytes.subarray(start, Number(range.slice(dash + 1))).includes(0x5b)) return undefined;
    if (id === want) return { id, start };
  }
  return undefined;
}
