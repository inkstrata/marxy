import { shortSize } from '../../../../../packages/core/src/viewer/archive.ts';
for (const n of [1023, 1024, 1048500, 1048575, 1048576, 1073689000, 1073741823]) console.log(n, '->', shortSize(n));
