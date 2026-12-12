import { logHead } from '../../../../../packages/core/src/log/head.ts';
import { summariseLog } from '../../../../../packages/core/src/log/summary.ts';
const E = '\x1b';
const lines = [
 `${E}[2m2024-01-15T10:23:45.123456Z${E}[0m ${E}[31mERROR${E}[0m ${E}[2mapp${E}[0m: boom`,
 `${E}[32m2024-01-15 10:23:45${E}[0m ERROR boom`,
 `2024-01-15 10:23:45 ${E}[31mERROR${E}[0m boom`,
 `2024-01-15 10:23:45 ${E}[1;31mERROR${E}[0m boom`,
 `[${E}[36m2024-01-15 10:23:45${E}[0m] ${E}[31mERROR${E}[0m boom`,
 `${E}[31m[ERROR]${E}[0m something`,
 `2024-01-15 10:23:45 [${E}[31mERROR${E}[0m] boom`,
 `${E}[90m10:23:45${E}[0m ${E}[33mWARN${E}[0m x`,
];
for (const l of lines) { const h = logHead(l); console.log(JSON.stringify(l.replaceAll(E,'ESC')), h ? `rank=${h.rank} level=${h.level&&l.slice(...h.level)}` : 'null'); }
const text = lines.slice(0,2).concat(lines.slice(0,2)).concat(lines.slice(0,2)).join('\n');
console.log(JSON.stringify(summariseLog(text).counts));
