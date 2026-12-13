import { renderSafeHtml } from '../../../../../packages/core/src/render/pipeline.ts';
const enc = new TextEncoder();
const cases: Record<string,string> = {
 crlf: '---\r\nauthor: Ünï Çode\r\ndate: 2026-09-14\r\n---\r\n# T\r\nbody\r\n',
 bom: '﻿---\nauthor: A\ndate: 2026-09-14\n---\n# T\n',
 quoted: '---\ndate: "2026-09-14"\nauthor: \'Jo "J" Q\'\n---\n# T\n',
 comment: '---\ndate: 2026-09-14 # when\nauthor: A # me\n---\n# T\n',
 datetime: '---\ndate: 2026-09-14T10:00:00Z\n---\n# T\n',
 feb30: '---\ndate: 2026-02-30\n---\n# T\n',
 year0: '---\ndate: 0000-01-01\n---\n# T\n',
 dupdate: '---\ndate: 2026-01-01\ndate: 2026-02-02\n---\n# T\n',
 emptydate: '---\ndate:\npublished: 2026-03-03\n---\n# T\n',
 nulldate: '---\ndate: null\npublished: 2026-03-03\n---\n# T\n',
 toml: '+++\nauthor = "Ann"\ndate = 2026-09-14\n+++\n# T\n',
 tomlq: '+++\ndate = "2026-09-14"\n+++\n# T\n',
 cjk: '---\nauthor: 日本語 ✓\ndate: 2026-09-14\n---\n# T\n',
 trailsp: '---\nauthor: Ann   \ndate: 2026-09-14  \n---\n# T\n',
 tab: '---\nauthor:\tAnn\n---\n# T\n',
 flow: '---\nauthor: [A, B]\ndate: 2026-09-14\n---\n# T\n',
 empty: '---\n---\n# T\n',
 dots: '---\nauthor: A\n...\n# T\n',
 nofirst: '\n---\nauthor: A\n---\n# T\n',
};
for (const [k,v] of Object.entries(cases)) {
  const bytes = enc.encode(v);
  const r = renderSafeHtml(bytes, {file:'t.md'} as any);
  const dd = [...r.html.matchAll(/<dd([^>]*)data-marxy-s="(\d+)" data-marxy-e="(\d+)"[^>]*>(.*?)<\/dd>/g)];
  console.log('==',k, JSON.stringify(r.html.slice(0,400)));
  for (const m of dd) console.log('   dd bytes', JSON.stringify(new TextDecoder().decode(bytes.slice(+m[2],+m[3]))), '->', m[4]);
}
