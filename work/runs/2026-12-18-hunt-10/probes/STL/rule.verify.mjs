import { toggleRule, ruleAbove } from 'file:///D:/Dev/marxy-wt/hunt-10/apps/desktop/src/kits/arrange.ts';
const shown = (id) => id !== 'H';
// control: no switched-off kit between: toggle removes the rule
console.log('control', JSON.stringify(toggleRule(['A','-','B'],'B')));
// bug: off kit H between rule and B
const a = toggleRule(['A','-','H','B'],'B');
console.log('off kit between', JSON.stringify(a), 'ruleAbove B =', ruleAbove(a,'B',shown));
console.log('count of rules', a.filter((x)=>x==='-').length);
