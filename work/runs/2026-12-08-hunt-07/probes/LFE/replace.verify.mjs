import { planReplace, applyPlan } from '/d:/Dev/marxy-wt/hunt-07/apps/desktop/src/source/replace.ts';
const text = 'a  \r\nb \nc\r\n'; // editor text: lineSeparator \n, so a CRLF line's CR is a character
for (const [search, replace] of [['\\s+$', ''], ['\\s*$', '!'], [' +$', ''], ['[ \\t]+(?=\\r?$)', '']]) {
  const plan = planReplace(text, { search, replace, regexp: true });
  console.log(JSON.stringify(search), '->', JSON.stringify(applyPlan(text, plan)), 'matches', plan.matches);
}
