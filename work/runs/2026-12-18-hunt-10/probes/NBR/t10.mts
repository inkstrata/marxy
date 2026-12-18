import { runTransform } from '../../../../../packages/core/src/transforms/registry.ts';
for (const id of ['title-headings','sentence-headings','promote','demote','x-headings','to-plain','to-slack']) for (const s of ['the setext heading here\n=======\n\ntext\n','Sub\n---\n\ntext\n']) console.log(id.padEnd(18), JSON.stringify(s),'->',JSON.stringify(runTransform(id,s)));
