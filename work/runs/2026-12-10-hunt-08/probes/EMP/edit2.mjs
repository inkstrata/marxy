const cases = [['md',[0xEF,0xBB,0xBF]],['md',[13,10]],['md',[13]],['md',[10]],['md',[]],['txt',[0xEF,0xBB,0xBF,13,10]],['txt',[0xFF,0xFE]],['txt',[0xFF,0xFE,0x61,0]]];
export default async ({ boot, plantBytes, open }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const race=(p,ms=6000)=>Promise.race([p,new Promise(r=>setTimeout(()=>r('TIMEOUT'),ms))]);
  const get = p => page.evaluate(async p => Array.from(await window.marxy.shell.peekFile(p)), p);
  let i=0;
  for (const [ext,b] of cases) {
    const path = `/demo/q${i++}.${ext}`;
    await plantBytes(page, path, Buffer.from(b));
    await open(page, path, 600);
    await page.keyboard.press('Control+3'); await page.waitForTimeout(300);
    await page.keyboard.press('Control+End');
    await page.keyboard.type('x'); await page.keyboard.press('Enter'); await page.keyboard.type('y');
    await page.keyboard.press('Control+s'); await page.waitForTimeout(400);
    const after = await get(path);
    // undo everything, save again
    for (let k=0;k<6;k++) await page.keyboard.press('Control+z');
    await page.keyboard.press('Control+s'); await page.waitForTimeout(400);
    const undone = await get(path);
    console.log(`${ext}[${b}] typed -> [${after}]   undo+save -> [${undone}] title=${await page.title()}`);
  }
};
