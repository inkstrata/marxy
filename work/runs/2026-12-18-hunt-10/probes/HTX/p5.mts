import { runTransform } from '../../../../../packages/core/src/transforms/registry.ts';
const R=(id:string,t:string)=>{console.log('==',id,JSON.stringify(t));console.log(JSON.stringify(runTransform(id,t)));};
R('to-slack','Visible text\n\n<!-- TODO: private note, do not share -->\n\nMore <!-- inline secret --> text\n');
R('to-jira','Visible text\n\n<!-- TODO: private note -->\n\nMore <!-- inline secret --> text\n');
R('to-html','Visible text\n\n<!-- TODO: private note -->\n\nMore <!-- inline secret --> text\n');
R('x-links','[w](<http://x.com/a>) [v](http://v.com/a_(b)) [h](#sec) [rel](docs/a.md)\n');
R('to-jira','[a|b](http://x.com) and ```\n\n```{code}\nx {code} y\n```\n');
R('to-slack','```\nx\n```\n\n    indented ``` code\n');
