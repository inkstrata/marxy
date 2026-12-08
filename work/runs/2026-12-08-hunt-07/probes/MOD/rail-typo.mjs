import { parseConfig, readSettings, writeFor, SETTINGS } from '../../../../../packages/theme/src/index.ts';
const row = SETTINGS.find((r) => r.key === 'rail');
const w = writeFor(row, 'Places Outline');
console.log('written', JSON.stringify(w));
const r = readSettings(new TextEncoder().encode(`rail = ${w.toml}\n`));
console.log('rail', JSON.stringify(r.config.rail), 'warnings', JSON.stringify(r.warnings));
const s = r.states.find((x) => x.row.key === 'rail');
console.log('value', JSON.stringify(s.value), 'invalid', s.invalid, 'changed', s.changed);
