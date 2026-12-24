import { zip, text } from './lib.mjs';
export default async ({ boot, plantBytes, open }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const z = zip([{name:'a.txt',data:'x'.repeat(5000)},{name:'b.txt',data:'y'.repeat(7000),satSize:true},{name:'empty/',dir:true}]);
  await plantBytes(page,'/demo/t.zip',z); await open(page,'/demo/t.zip',1500);
  console.log(await text(page));
};
