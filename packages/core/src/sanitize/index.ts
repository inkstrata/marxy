// The sanitiser's public surface. `packages/core/src/index.ts` is not this file's to
// edit, so callers import this file directly until the package index names it.

export { sanitizeHtml } from './sanitize-html.ts';
export type { Removal, SanitizeResult } from './sanitize-html.ts';
export {
  BLOCK_ELEMENTS, DEFAULT_POLICY, FOREIGN_ROOTS, EXPORT_POLICY, PROVENANCE_ATTRIBUTES, RAW_TEXT_ELEMENTS, RENDERED_POLICY,
  VOID_ELEMENTS, WIDE_POLICY, WIDE_RENDERED_POLICY, policyFor, withProvenance,
} from './policy.ts';
export { GATE_DOCUMENT_DIRECTORY, GATE_DOCUMENT_ORIGIN, RESOLUTION_BASES } from './document-origin.ts';
export type { AttributeRule, ElementRule, Policy, ProvenanceNames, UrlContext } from './policy.ts';
export { opensWithScheme, sanitizeHref, sanitizeUrl } from './urls.ts';
export type { UrlDecision } from './urls.ts';
export { escapeAttribute, escapeText } from './escape.ts';
