import { runTransform } from '../../../../../packages/core/src/transforms/registry.ts';
const R=(id:string,t:string)=>{console.log('==',id,JSON.stringify(t));console.log(JSON.stringify(runTransform(id,t)));};
R('title-headings','# fish &amp; chips &nbsp;and &copy; stuff {#my-id}\n\nsee [x](#my-id)\n');
R('sentence-headings','# Setup Guide {#Setup}\n\nsee [x](#Setup)\n');
