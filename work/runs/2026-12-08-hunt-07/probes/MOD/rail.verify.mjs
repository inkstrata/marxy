import { readSettings } from '../../../../../packages/theme/src/index.ts';
for (const src of ['rail = []', 'rail = ["Places"]', 'rail = ["places"]', 'rail = ["places ", "x"]', 'rail = ["places", "x"]']) {
  const r = readSettings(new TextEncoder().encode(src + '\n'));
  console.log(src.padEnd(26), 'rail', JSON.stringify(r.config.rail), 'warn', r.warnings.length);
}
