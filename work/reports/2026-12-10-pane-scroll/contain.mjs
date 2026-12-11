// The probe again with `overscroll-behavior: contain` added to the panel body by a style tag (no source change), to
// see whether it stops the page moving, including for a panel with nothing to scroll.
import probe from './probe.mjs';
export default async (ctx) => {
  const boot = ctx.boot;
  ctx.boot = async (...a) => { const page = await boot(...a); await page.addStyleTag({ content: '.marxy-l-body { overscroll-behavior: contain; }' }); return page; };
  await probe(ctx);
};
