// A page that runs is given Marxy's own copy of a typeface it asks Google Fonts for, where Marxy ships one; nothing is asked
// of Google, and the system's face stands in for the rest. Pure: text in, text out.

/** Where the shell serves the shipped faces, from beside the page (src-tauri/src/run_page.rs, `FONTS`). */
const AT = '.marxy-fonts/';

/** The shipped files of each family Google serves (fonts/fonts.css, which a test holds this to). */
export const SHIPPED: Readonly<Record<string, readonly { readonly file: string; readonly weight: string; readonly style: 'normal' | 'italic' }[]>> = {
  Literata: [
    { file: 'Literata.ttf', weight: '200 900', style: 'normal' },
    { file: 'Literata-Italic.ttf', weight: '200 900', style: 'italic' },
  ],
  'Source Serif 4': [{ file: 'SourceSerif4.ttf', weight: '200 900', style: 'normal' }],
  'Atkinson Hyperlegible Next': [
    { file: 'AtkinsonHyperlegibleNext.woff2', weight: '200 800', style: 'normal' },
    { file: 'AtkinsonHyperlegibleNext-Italic.woff2', weight: '200 800', style: 'italic' },
  ],
  Inter: [{ file: 'InterVariable.woff2', weight: '100 900', style: 'normal' }],
  'JetBrains Mono': [{ file: 'JetBrainsMono.ttf', weight: '100 800', style: 'normal' }],
};

const ASKED = /(?:https?:)?\/\/fonts\.googleapis\.com\/css2?\?([^"'\s<>)]{1,4000})/gi;

/** The families the page names in an address of Google Fonts' stylesheets, and where the first is named. */
function asked(html: string): { families: Set<string>; at: number } {
  const families = new Set<string>();
  let at = -1;
  for (const m of html.matchAll(ASKED)) {
    if (at < 0) at = m.index;
    for (const family of new URLSearchParams(m[1]!.replaceAll('&amp;', '&')).getAll('family')) {
      // `css2` names a family to a parameter, with its weights after a colon; the older `css` has them all in one, `|` between.
      for (const one of family.split('|')) families.add(one.split(':')[0]!.trim());
    }
  }
  return { families, at };
}

/** `html` with the shipped faces it asks Google for declared just before it asks; the same text when it asks for none. */
export function withShippedFonts(html: string): string {
  const { families, at } = asked(html);
  const faces = [...families].flatMap((family) =>
    Object.hasOwn(SHIPPED, family)
      ? SHIPPED[family]!.map((f) => `@font-face{font-family:"${family}";src:url("${AT}${f.file}");font-weight:${f.weight};font-style:${f.style};font-display:swap}`)
      : [],
  );
  if (faces.length === 0) return html;
  // Before the tag that asks, a <link> or the <style> of an @import: in the head, and never ahead of the doctype.
  const before = html.slice(0, at).toLowerCase();
  const tag = Math.max(before.lastIndexOf('<link'), before.lastIndexOf('<style'));
  if (tag < 0) return html;
  return `${html.slice(0, tag)}<style>${faces.join('')}</style>${html.slice(tag)}`;
}
