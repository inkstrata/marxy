import { inZone } from '../../../../../packages/core/src/log/summary.ts';
import { logStamp } from '../../../../../packages/core/src/log/head.ts';
for (const s of ['2024-01-15 10:23:45,123+01:00','2024-01-15 10:23:45.123 +01:00','2024-01-15 10:23:45 +0100','2024-01-15 10:23:45,123 +0100','2024-01-15T10:23:45Z','2024-01-15 10:23:45 Z','2024-01-15 10:23:45.1234567Z','2024-01-15 10:23:45-0500', '10/Oct/2024:13:55:36 +0000','2003-10-11T22:14:15.003123+02:00']) {
 console.log(JSON.stringify(s), JSON.stringify(inZone(s, 0)), logStamp(s).iso);
}
