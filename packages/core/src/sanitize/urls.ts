// The URL decision. Made by resolving the value with the URL parser and inspecting the
// result, never by scanning the string for a scheme: `/\host`, `\\host`, `//host` and `http:\\host`
// are the same attack written four ways, and only a parser is guaranteed to read them the way the
// browser will.

import { MAX_DECODING_PASSES, decodeAttributeReferences, decodeReferences, decodesFurther } from './escape.ts';
import { RESOLUTION_BASES } from './document-origin.ts';
import type { Policy, UrlContext } from './policy.ts';

export interface UrlDecision {
  readonly allowed: boolean;
  /** The value to emit: the parsed form when it is absolute, the cleaned reference when it is local. */
  readonly value: string;
  /** How the value reads under the strictest base (see `document-origin.ts`); for the record. */
  readonly resolved?: string;
  /** Whether the value addresses an authority of its own rather than the document's. */
  readonly absolute?: boolean;
  /** Lowercase scheme when the value is absolute; present on refusals so callers need not re-parse. */
  readonly scheme?: string;
  /** Why it was refused, for the notice that will read the removal report. */
  readonly reason?: string;
}

/** Removed anywhere in a URL by every parser, which is why `java&#9;script:` is `javascript:`. */
const TAB_OR_NEWLINE = /[\t\n\r]/g;
/** Stripped from both ends by every parser, NUL included. */
const SURROUNDING_C0 = /^[\u0000-\u0020]+|[\u0000-\u0020]+$/g;
/** A leading scheme, which makes the value absolute whatever it resolves to under any one base. */
const SCHEME_PREFIX = /^[a-z][a-z0-9+.-]*:/i;
/**
 * A file's name with a line, a column or a last line after it, and nothing more: `plan.md:68`, `plan.md:68:3`,
 * `plan.md:68-70`. The name has an extension and only a line's digits follow it. A URL parser takes `plan.md` for a scheme,
 * and a scheme may indeed hold dots (`com.example.app:`), so the address is never emitted as it is written: `sanitizeHref`.
 */
const NAME_AND_LINE = /^[a-z][a-z0-9+.-]*\.[a-z0-9]{1,12}:0{0,8}[1-9]\d{0,8}(?::\d{1,9})?(?:-\d{1,9})?$/i;
/** What is left may not contain a control character: it would be encoded, and we would be guessing. */
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/;

/**
 * Two readings of the same attribute. The scheme is judged on the aggressive one (references decoded
 * to a fixed point, semicolon optional), so nothing hides behind a second decoding. The value emitted
 * is the one a browser will actually use (one attribute-rule pass), so a query parameter named
 * `sol` or `amp` survives; it is judged too, and either reading being refused refuses the value.
 * The guarantee is that the emitted string is itself judged and escaped once; the strict reading is
 * defence in depth.
 */
export function sanitizeUrl(raw: string, context: UrlContext, policy: Policy): UrlDecision {
  const decoded = decodeReferences(raw);
  if (decodesFurther(decoded)) {
    return { allowed: false, value: decoded, reason: `character references nested more than ${MAX_DECODING_PASSES} deep` };
  }
  const strict = decide(decoded, context, policy);
  if (!strict.allowed) return strict;
  const emitted = decodeAttributeReferences(raw);
  return emitted === decoded ? strict : decide(emitted, context, policy);
}

/**
 * Whether an address opens with a scheme: `mailto:`, `C:`, one nobody has heard of. The one exception is a file's name with
 * a line (`plan.md:68`), which leads to the file beside the page. This is for what follows a link: a browser is given such
 * an address only as `sanitizeHref` writes it.
 */
export const opensWithScheme = (address: string): boolean => SCHEME_PREFIX.test(address) && !NAME_AND_LINE.test(address);

/**
 * The address of an `<a>`: what `sanitizeUrl` says, but for a file's name with a line (`plan.md:68`), which it refuses as an
 * unknown scheme. That one is written as the path it is, `./plan.md:68`, which no browser reads as a scheme. Only for the
 * `href` a reader follows: a form's action, a frame's and an image's source have `sanitizeUrl`'s answer.
 */
export function sanitizeHref(raw: string, policy: Policy): UrlDecision {
  const decision = sanitizeUrl(raw, 'link', policy);
  if (decision.allowed) return decision;
  // The value a browser would read. It holds no reference once it matches, so there is no second reading to hide in.
  const value = decodeAttributeReferences(raw).replace(TAB_OR_NEWLINE, '').replace(SURROUNDING_C0, '');
  return NAME_AND_LINE.test(value) ? decide(`./${value}`, 'link', policy) : decision;
}

function decide(decoded: string, context: UrlContext, policy: Policy): UrlDecision {
  const value = decoded.replace(TAB_OR_NEWLINE, '').replace(SURROUNDING_C0, '');
  if (value === '') return { allowed: false, value: '', reason: 'empty' };
  if (CONTROL.test(value)) {
    return { allowed: false, value, reason: 'a control character inside the reference' };
  }

  const [first, second, third] = RESOLUTION_BASES;
  let here: URL;
  let elsewhere: URL;
  let otherScheme: URL;
  try {
    here = new URL(value, first);
    elsewhere = new URL(value, second);
    otherScheme = new URL(value, third);
  } catch {
    return { allowed: false, value, reason: 'the URL parser refused it, so nothing here can be sure what it means' };
  }

  // A relative reference inherits its base, so it differs between two hosts; an absolute one does not.
  // A value that opens with a scheme is absolute even when the parser would resolve it against a
  // base of the same scheme (`https:evil.example/x` is relative under an https base, but under
  // `asset:` or `tauri:` it names a host), so it is judged by its scheme rather than by resolution.
  const schemed = SCHEME_PREFIX.test(value);
  if (schemed) {
    // Parsed on its own: against a base it would read as a path under that base.
    try {
      here = new URL(value);
    } catch {
      return { allowed: false, value, reason: 'the URL parser refused it, so nothing here can be sure what it means' };
    }
  }
  const absolute = schemed || here.href === elsewhere.href;
  if (!absolute) return { allowed: true, value, resolved: here.href, absolute: false };

  if (!schemed && here.protocol !== otherScheme.protocol) {
    return {
      allowed: false, value, resolved: here.href, absolute: true,
      reason: 'a scheme-relative reference addresses a host under whatever scheme the document was loaded with, which is not ours to guess',
    };
  }

  const scheme = here.protocol.slice(0, -1).toLowerCase();
  if (!policy.urlSchemes[context].includes(scheme)) {
    return {
      allowed: false, value: here.href, resolved: here.href, absolute: true, scheme,
      reason: `scheme ${scheme}: is not allowed in a ${context}`,
    };
  }
  // Emitted in its parsed form: what the browser will actually use, with the host in its canonical
  // spelling, so a confusable or punycoded host cannot read as one thing here and another there.
  return { allowed: true, value: here.href, resolved: here.href, absolute: true };
}
