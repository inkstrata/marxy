import { toggleRule, ruleAbove, placeKit, moveKit, toggleOnRail } from 'file:///D:/Dev/marxy-wt/hunt-10/apps/desktop/src/kits/arrange.ts';
const shown = (id) => id !== 'H';
let o = ['A','-','H','B'];
console.log('rule above B', ruleAbove(o,'B',shown));
let o2 = toggleRule(o,'B'); console.log(JSON.stringify(o2), ruleAbove(o2,'B',shown));
let o3 = toggleRule(o2,'B'); console.log(JSON.stringify(o3), ruleAbove(o3,'B',shown));
