import { copyAsFromText, COPY_TARGETS } from '../../../../../packages/core/src/operations/copy-as.ts';
const src = 'First line.\r\n\r\n| a | b |\r\n| - | - |\r\n| =1+1 | x\\|y |\r\n\r\nNote[^1] here.\r\n\r\n[^1]: The footnote.\r\n\r\nLast.';
const input = copyAsFromText(src, { path: '/d/x.md' });
for (const t of COPY_TARGETS) {
  let out;
  try { out = t.build(input); } catch (e) { out = { text: 'THROW ' + e }; }
  console.log('=== ' + t.id + '\n' + JSON.stringify(out.text) + (out.html ? '\nHTML ' + JSON.stringify(out.html) : ''));
}
// single last block: footnote definition only
const fn = copyAsFromText('[^1]: The footnote.\r\n', {});
console.log('=== footnote-only plain', JSON.stringify(fn.plain()), JSON.stringify(fn.rich().html));
