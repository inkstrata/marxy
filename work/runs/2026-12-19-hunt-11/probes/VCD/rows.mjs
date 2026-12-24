import { FILE_TYPES } from '../../../../../packages/core/src/kind/registry.ts';
import { ROW_KIND_WORDS } from '../../../../../packages/core/src/kind/words.ts';
for (const r of FILE_TYPES) if (r.viewer !== 'text' && !ROW_KIND_WORDS[r.id]) console.log(r.id, r.kind, r.viewer, r.reading, String(r.match?.extensions ?? r.match).slice(0,60));
