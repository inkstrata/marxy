import { durationWords } from '../../../../../packages/core/src/viewer/media.ts';
for (const s of [59.94, 59.95, 59.99, 119.6, 179.5, 3599.6, 7199, 7199.9, 3600]) console.log(s, '->', durationWords(s));
