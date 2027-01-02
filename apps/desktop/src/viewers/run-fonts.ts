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

/** Each `<link>` tag and `<style>` element of the page, and where it starts: none a script holds as text, and none in a comment. */
function* asking(html: string): Generator<{ at: number; text: string }> {
  const open = /<(script|link|style)\b|<!--/gi;
  for (let m = open.exec(html); m; m = open.exec(html)) {
    const tag = m[1]?.toLowerCase();
    const close = tag === undefined ? /-->/g : tag === 'link' ? />/g : tag === 'style' ? /<\/style/gi : /<\/script/gi;
    close.lastIndex = open.lastIndex;
    // Left open to the end of the page: nothing after it is a tag.
    if (!close.test(html)) return;
    if (tag === 'link' || tag === 'style') yield { at: m.index, text: html.slice(m.index, close.lastIndex) };
    open.lastIndex = close.lastIndex;
  }
}

/** The families the page asks Google Fonts' stylesheets for, and where the tag that asks first starts. */
function asked(html: string): { families: Set<string>; at: number } {
  const families = new Set<string>();
  let at = -1;
  for (const tag of asking(html)) {
    for (const m of tag.text.matchAll(ASKED)) {
      if (at < 0) at = tag.at;
      for (const family of new URLSearchParams(m[1]!.replaceAll('&amp;', '&')).getAll('family')) {
        // `css2` names a family to a parameter, with its weights after a colon; the older `css` has them all in one, `|` between.
        for (const one of family.split('|')) families.add(one.split(':')[0]!.trim());
      }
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
  // Before the tag that asks: in the head, and never ahead of the doctype.
  return faces.length === 0 ? html : `${html.slice(0, at)}<style>${faces.join('')}</style>${html.slice(at)}`;
}
