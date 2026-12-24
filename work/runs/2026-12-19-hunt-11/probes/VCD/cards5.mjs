const png = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000001e221bc330000000049454e44ae426082','hex');
const files = { 'a.png': Buffer.from('hello there\n'), 'b.txt': png, 'empty.png': Buffer.alloc(0), 'empty.bin': Buffer.alloc(0), 'empty.zip': Buffer.alloc(0), 'empty.pdf': Buffer.alloc(0), 'notes.pdf': Buffer.from('just text\n'), 'c.jpg': png, 'tiny.zip': Buffer.from('PK'), 'e.sqlite': Buffer.alloc(0), 'e.mp3': Buffer.alloc(0), 'e.ttf': Buffer.alloc(0), 'e.docx': Buffer.alloc(0) };
export default async ({ boot, plantBytes, open }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  for (const [n, b] of Object.entries(files)) {
    await plantBytes(page, '/demo/' + n, b); await open(page, '/demo/' + n, 1500);
    console.log('###', n, '=>', await page.evaluate(() => (document.querySelector('.marxy-fcard')?.innerText ?? 'NOCARD ' + (document.querySelector('[data-marxy-viewer]')?.getAttribute('data-marxy-viewer') ?? '') + ' ' + (document.querySelector('.marxy-pane [class*=page], main')?.innerText ?? '').slice(0,120)).replace(/\n+/g,' / ').slice(0,360)));
  }
};
