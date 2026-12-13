import { cleanPage } from '../../../../../packages/core/src/page/clean.ts';
for (const v of ['<style>a{background:u\\72l(https://e.test/x)}</style><p>x</p>','<style>a{background:image-set("https://e.test/x" 1x)}</style><p>x</p>','<style>a{background:url(https://e.test/x)}</style><p>x</p>']) { const r = cleanPage(v); console.log(JSON.stringify(v), '=>', JSON.stringify(r).slice(0,400)); }
