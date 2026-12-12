import { txItem } from '../../../../../apps/desktop/src/left/transforms-model.ts';
const f = (t, sel = null) => JSON.stringify(txItem('tabs-to-spaces').fx(t, sel, null).text);
console.log('plain  ', f('\tx\n\tx\n'));
console.log('bom    ', f('﻿\tx\n\tx\n'));
console.log('emoji  ', f('a😀\tb\nab\tb\n'));
console.log('cjk    ', f('日\tb\nab\tb\n'));
