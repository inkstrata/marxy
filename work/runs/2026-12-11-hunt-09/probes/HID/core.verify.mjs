import { renderSafeHtml } from '../../../../../packages/core/src/render/pipeline.ts';
import { parseMarkdown } from '../../../../../packages/core/src/parse/parse.ts';
import { headingStartsById, fragmentId, headingIdsForDocument } from '../../../../../packages/core/src/render/heading-ids.ts';
import { sectionRows } from '../../../../../apps/desktop/src/left/doc-model.ts';
const ids = (md) => [...renderSafeHtml(md, { file: 't.md' }).html.matchAll(/<h\d([^>]*)>/g)].map((m) => (/ id="([^"]*)"/.exec(m[1]) || [])[1] ?? null);
// HID-01 via real parse
const md1 = '# Notes\n\na\n\n# Notes\n\nb\n\n# Notes 2\n\nc\n';
const doc1 = parseMarkdown(md1, { file: 't.md' });
console.log('HID-01 page ids', JSON.stringify(ids(md1)));
const heads = [...md1.matchAll(/^# (.*)$/gm)].map((m) => ({ text: m[1], level: 1, start: m.index, end: m.index + m[0].length, words: 1 }));
console.log('HID-01 row keys', sectionRows(heads).map((r) => r.key).join(' '));
// HID-03
console.log('HID-03', JSON.stringify(ids('# A {#b}\n\n# B\n')), JSON.stringify(ids('# Foo\n\n# Bar {#foo}\n\n# Foo\n')), JSON.stringify(ids('# Hash \\{#x}\n')));
// HID-04
const md4 = '# Forms\n\n[f](#forms)\n\n# Setup\n';
const s = headingStartsById(parseMarkdown(md4, { file: 't.md' }));
console.log('HID-04 ids', JSON.stringify(ids(md4)), '#forms', s.get(fragmentId('#forms')), '#setup', s.get(fragmentId('#setup')), '#Setup', s.get(fragmentId('#Setup')));
// HID-07
for (const a of ['a+b', 'a/b', 'a~b']) { const m = `# Intro {#${a}}\n\n[go](#${a})\n`; console.log('HID-07', a, JSON.stringify(ids(m)), 'links map has', headingStartsById(parseMarkdown(m, { file: 't.md' })).has(fragmentId('#' + a))); }
