import { parseMarkdown } from '../../../../../packages/core/src/parse/parse.ts';
import { partsOf } from '../../../../../packages/core/src/reading/parts.ts';
const md = (eol) => ['# t', '', 'text', '', '```json', '{"a":1}', '```', ''].join(eol);
for (const [n, eol] of [['LF', '\n'], ['CRLF', '\r\n'], ['CR', '\r']]) {
  const b = new TextEncoder().encode(md(eol));
  console.log(n, JSON.stringify(partsOf(parseMarkdown(b), b).map((p) => [p.firstLine, p.lastLine])));
}
