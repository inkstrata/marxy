const N = 1500;
const rep = (f) => Array.from({ length: N }, (_, i) => f(i));
const files = {
  'a.yaml': rep((i) => `key${i}:\n  name: n${i}\n  list: [1, 2, 3]`).join('\n') + '\n',
  'a.toml': rep((i) => `[sec${i}]\nname = "n${i}"\nval = ${i}`).join('\n') + '\n',
  'a.ini': rep((i) => `[sec${i}]\nname=n${i}\nval=${i}`).join('\n') + '\n',
  'a.xml': '<root>' + rep((i) => `<item id="${i}"><name>n${i}</name></item>`).join('\n') + '</root>',
  'a.html': '<html><body>' + rep((i) => `<p>HTML paragraph ${i} with text that is long enough to wrap in the column.</p>`).join('\n') + '</body></html>',
  'a.jsonl': rep((i) => JSON.stringify({ id: i, msg: `m${i}` })).join('\n') + '\n',
  'a.srt': rep((i) => `${i + 1}\n00:00:${String(i % 60).padStart(2, '0')},000 --> 00:00:${String(i % 60).padStart(2, '0')},500\nSubtitle ${i}\n`).join('\n'),
  'a.tex': '\\documentclass{article}\\begin{document}\n' + rep((i) => `Paragraph ${i} of tex text that is long.\n`).join('\n') + '\\end{document}\n',
  'a.rst': rep((i) => `Title ${i}\n========\n\nBody ${i} text.\n`).join('\n'),
  'a.ics': 'BEGIN:VCALENDAR\n' + rep((i) => `BEGIN:VEVENT\nSUMMARY:E${i}\nDTSTART:20260101T0${i % 10}0000Z\nEND:VEVENT`).join('\n') + '\nEND:VCALENDAR\n',
  'a.tsv': rep((i) => `${i}\tname${i}\t${i}`).join('\n') + '\n',
  'a.org': rep((i) => `* Heading ${i}\nbody ${i}\n`).join('') ,
  'a.py': rep((i) => `def f${i}():\n    return ${i}\n`).join('\n'),
  'a.sh': rep((i) => `echo line ${i}`).join('\n') + '\n',
  'a.env': rep((i) => `KEY${i}=value${i}`).join('\n') + '\n',
  'a.poem.txt': rep((i) => `Verse line ${i}`).join('\n') + '\n',
  'a.md': '# T\n\n' + rep((i) => `Para ${i} of the markdown.`).join('\n\n') + '\n',
  'a.mdx': '# T\n\n' + rep((i) => `Para ${i} of the mdx.`).join('\n\n') + '\n',
  'a.ipynb': JSON.stringify({ nbformat: 4, nbformat_minor: 5, metadata: {}, cells: rep((i) => ({ cell_type: 'markdown', metadata: {}, source: [`cell ${i} text`] })) }),
  'a.eml': 'From: a@b.c\nTo: d@e.f\nSubject: s\n\n' + rep((i) => `Body line ${i}`).join('\n\n') + '\n',
  'a.csv': 'a,b\n' + rep((i) => `${i},x${i}`).join('\n') + '\n',
  'a.svg': '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect width="10" height="10"/></svg>',
  'a.bib': rep((i) => `@book{k${i},\n title={T${i}},\n author={A${i}}\n}\n`).join('\n'),
  'a.dockerfile': rep((i) => `RUN echo ${i}`).join('\n') + '\n',
  'a.sql': rep((i) => `SELECT ${i} FROM t${i};`).join('\n') + '\n',
  'a.css': rep((i) => `.c${i} { color: red; }`).join('\n') + '\n',
};
export default async ({ boot, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  await plantText(page, '/demo/z.md', '# Z\n\nz\n');
  for (const [n, t] of Object.entries(files)) await plantText(page, '/demo/' + n, t);
  const sleep = (ms) => page.waitForTimeout(ms);
  const o = async (p) => { await page.evaluate((p) => window.marxy.handle.open(p), p); await sleep(900); };
  for (const n of Object.keys(files)) {
    try {
      await o('/demo/' + n);
      const h = await page.evaluate(() => document.scrollingElement.scrollHeight - innerHeight);
      const tgt = Math.round(h * 0.4);
      await page.evaluate((t) => scrollTo(0, t), tgt); await sleep(600);
      const a = await page.evaluate(() => Math.round(scrollY));
      await o('/demo/z.md'); await o('/demo/' + n);
      const b = await page.evaluate(() => Math.round(scrollY));
      const info = await page.evaluate(() => [document.body.dataset.marxyMode, document.querySelector('[data-marxy-reading]')?.dataset.marxyReading ?? '', document.title]);
      console.log(n.padEnd(14), 'range', h, 'scrolled', a, 'back', b, b < a - 150 || b > a + 150 ? '<<<< MISMATCH' : '', info.join('|'));
    } catch (e) { console.log(n, 'ERR', String(e).slice(0, 80)); }
  }
};
