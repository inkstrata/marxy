export default async ({ boot, plantBytes, open, shot }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  for (const [n,s] of [['lf','\n'],['lf2','\n\n']]) {
    await plantBytes(page, `/demo/z-${n}.csv`, Buffer.from(s));
    await open(page, `/demo/z-${n}.csv`, 900);
    await shot(page, `csv-${n}`, { clip: { x: 520, y: 0, width: 1500, height: 700 } });
  }
};
