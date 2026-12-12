import { renderSafeHtml } from '../../../../../packages/core/src/render/pipeline.ts';
const s='Before.\n\n<details><summary>raw</summary>hidden html</details>\n\nAfter.\n';
console.log(renderSafeHtml(new TextEncoder().encode(s),{file:'t.md'} as any).html);
