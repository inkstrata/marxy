import { localLinkTarget } from '../../../../../apps/desktop/src/selection/link-target.ts';
const doc = 'C:/r/docs/a.md', root = 'C:/r';
for (const h of ['b.md#Sec','b.md?x=1#s','b.md?x=1','./b.md','sub/../b.md','b%2Emd','B.MD','b.md#','#top','b.md#a#b','sub\\b.md','b.md ','%20b.md','b.md%23x','c.TXT','../README.md','/b.md','b.markdown','b.md#%E0%A4%A','b.mdx','.md','sub/','sub/.md','b.md#L3-L5']) {
  let r: any; try { r = localLinkTarget(doc, h, root); } catch (e:any) { r = 'THROW '+e.message }
  console.log(JSON.stringify(h).padEnd(18), JSON.stringify(r));
}
for (const [d,root] of [['/home/u/r/docs/a.md','/home/u/r'],['/home/u/r/a.md','/home/u/r']] as const) for (const h of ['b.md','../../x.md','b\\c.md','%5C%5Chost/x.md','a/%2e%2e/b.md','/home/u/r/b.md','b.md#X']) console.log('posix',JSON.stringify(h).padEnd(18), JSON.stringify(localLinkTarget(d,h,root)));
