import { parseMarkdown } from '../../../../../packages/core/src/parse/parse.ts';
import { renderSafeHtml } from '../../../../../packages/core/src/render/pipeline.ts';
import { headingStartsById, fragmentId } from '../../../../../packages/core/src/render/heading-ids.ts';
const md = '# Forms\n\nSee [forms](#forms) and [loc](#location).\n\n# Location\n\n# Setup\n\n[s](#Setup)\n';
console.log([...renderSafeHtml(md,{file:'t.md'}).html.matchAll(/<h\d[^>]* id="([^"]*)"/g)].map(m=>m[1]));
const s = headingStartsById(parseMarkdown(md,{file:'t.md'}));
for (const f of ['#forms','#location','#Setup','#setup']) console.log(f, s.get(fragmentId(f)));
