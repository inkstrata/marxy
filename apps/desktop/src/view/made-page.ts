// The page a view shows, as it was made: the record the view keeps of it, and the sanitised HTML of a parse kept for the
// next time it is shown.
import type { Document } from '@marxy/core';
import { renderDocumentSafeHtml } from '@marxy/core/src/render/index.ts';
import type { RenderRecord } from '../render/incremental.ts';
import type { BlockList, NodeMap } from '../render/post.ts';
import type { OpenDocument } from './rendered-view.ts';

/** An `OpenDocument` whose `html` is made when first read. */
export function openDocumentOf(
  ast: Document,
  nodeMap: NodeMap,
  blocks: BlockList,
  render: RenderRecord | null,
  html: () => string,
): OpenDocument {
  let made: string | undefined;
  return {
    ast,
    nodeMap,
    blocks,
    render,
    get html() {
      return (made ??= html());
    },
  };
}

/**
 * The sanitised page of a parse under a policy. A parse is replaced, never edited, when its bytes change, so one
 * parse and one policy always give the same page: a document coming back from a warm store mounts it without rendering again.
 */
const pages = new WeakMap<object, { readonly policy: object; readonly page: ReturnType<typeof renderDocumentSafeHtml> }>();
export function sanitisedPage(ast: Parameters<typeof renderDocumentSafeHtml>[0], policy: NonNullable<Parameters<typeof renderDocumentSafeHtml>[1]>): ReturnType<typeof renderDocumentSafeHtml> {
  const kept = pages.get(ast);
  if (kept && kept.policy === policy) return kept.page;
  const page = renderDocumentSafeHtml(ast, policy);
  pages.set(ast, { policy, page });
  return page;
}
