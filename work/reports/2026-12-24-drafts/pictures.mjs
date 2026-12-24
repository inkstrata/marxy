// The pictures of the design: today's app with the proposed notices, rows and page put into it.
// From apps/desktop: node scripts/shots.mjs ../../work/reports/2026-12-24-drafts/pictures.mjs --scale 1 --out ../../work/reports/2026-12-24-drafts
const FILE = 'plans/pg16-upgrade-plan.md';

const ask = (page, text, labels) =>
  page.evaluate(
    async ([t, ls]) => {
      const { notify } = await import('/src/notices/index.ts');
      notify({ kind: 'decision', text: t, actions: ls.map((label) => ({ label, onClick() {} })) }, { pane: document.querySelector('section.marxy-pane') });
    },
    [text, labels],
  );

const TYPED = `# What you typed in pg16-upgrade-plan.md

Marxy closed before these changes were saved, and the file has changed since, so they were not put into it. 2 places, last typed 24 December 2026, 14:32. This page is a view of them: Marxy keeps them until you throw them away.

## After “Expected downtime is **under 4 minutes**, dominated by the final sync”

In place of:

\`\`\`\`
and the DNS flip.
\`\`\`\`

You typed:

\`\`\`\`
, the DNS flip and one restart of the poolers. Ask the platform team to hold deploys
from 21:00, and to say so in the channel.
\`\`\`\`

## After “which the analytics team has asked for twice.”

You typed:

\`\`\`\`
They will test the new standby on Thursday.
\`\`\`\`
`;

export default async ({ boot, shot }) => {
  let page = await boot(FILE);
  await ask(page, 'Marxy closed before your changes to pg16-upgrade-plan.md were saved · 3 places, last typed today, 14:32', ['Put them back', 'Throw them away']);
  await shot(page, 'offer');

  page = await boot(FILE);
  await ask(page, 'pg16-upgrade-plan.md changed after Marxy closed, so your unsaved changes cannot go back into it · 2 places, last typed today, 14:32', ['Open what you typed', 'Throw it away']);
  await shot(page, 'changed');

  page = await boot(FILE);
  await page.evaluate(async (text) => {
    const { openScratch } = await import('/src/document/scratch.ts');
    await openScratch(text, { label: 'What you typed in pg16-upgrade-plan.md', beside: true });
  }, TYPED);
  await page.waitForTimeout(5000);
  await shot(page, 'typed');

  page = await boot(FILE);
  await page.keyboard.press('Control+Alt+v');
  await page.waitForTimeout(800);
  await page.evaluate(async () => {
    const { sec, row } = await import('/src/left/ui.ts');
    const now = [...document.querySelectorAll('.marxy-left-sec, [class*=sec]')].find((e) => e.textContent.startsWith('Now'));
    const verbs = () => [];
    now.before(
      sec('Not saved last time', 'kept until you answer'),
      row({ k: 'd1', tw: '●', nm: 'pg16-upgrade-plan.md', small: '3 places', as: 'today, 14:32', what: 'plan', go: 'put them back', run() {}, verbs }),
      row({ k: 'd2', tw: '●', nm: 'A new document', small: '340 words', as: 'today, 14:29', what: 'new', go: 'open it', run() {}, verbs }),
      row({ k: 'd3', tw: '●', nm: 'release-notes.md', small: '1 place · the file changed since', as: '22 Dec, 09:10', what: 'notes', go: 'open what you typed', run() {}, verbs }),
    );
  });
  await shot(page, 'versions', { clip: { x: 0, y: 36, width: 720, height: 420 } });
};
