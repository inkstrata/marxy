// Inline HTML with a bounded search for the end of a comment, CDATA, a declaration or an instruction.
//
// micromark reads each of the four from its opening to the end of the text when nothing closes it, gives up, and does
// the same at the next `<`: a paragraph of n openings costs n squared (10,000 `a <!A ` took 2.6 s). An opening that
// ran out says no later one of its kind closes either, for what would close that one would have closed it too. So
// each kind may run out once in one text; after that its openings are read no further than the opening itself, and
// are the text they were. Tags are micromark's own: outside a quoted value they end at the next `<`.

import { constructOf, type Construct } from './bounded-attention.ts';

const HTML = 'htmlText';
/** What opens each kind. A declaration is `<!` and a letter. */
const OPENS = ['<!--', '<?', '<![CDATA[', '<!A'] as const;

/** One text's tokenizer, and the kinds that ran out in it. */
interface HtmlContext {
  marxyRanOut?: Set<string>;
}

/** The kind `start` opens, or whether it may yet open one. */
function kindOf(start: string): string | boolean {
  if (/^<![A-Za-z]$/.test(start)) return '<!A';
  for (const opens of OPENS) {
    if (start === opens) return opens;
    if (opens.startsWith(start)) return true;
  }
  return false;
}

export function boundedHtml(): Record<string, unknown> {
  const construct: Construct = {
    name: 'boundedHtmlText',
    add: 'after',
    tokenize(effects, ok, nok) {
      const text: HtmlContext = this;
      let start = '';
      let kind: string | boolean = true;
      const failed = (code: unknown) => {
        if (code === null && typeof kind === 'string') (text.marxyRanOut ??= new Set()).add(kind);
        return nok(code);
      };
      let state = constructOf(this.parser, 60, HTML).tokenize!.call(this, effects, ok, failed);
      const opening = (code: number | null): unknown => {
        // A line ending or the end of the text is in no opening.
        start += code === null || code < 0 ? '\n' : String.fromCharCode(code);
        kind = kindOf(start);
        state = state(code);
        if (kind === true) return opening;
        return typeof kind === 'string' && text.marxyRanOut?.has(kind) ? nok : state;
      };
      return opening;
    },
  };
  return { disable: { null: [HTML] }, text: { 60: construct } };
}
