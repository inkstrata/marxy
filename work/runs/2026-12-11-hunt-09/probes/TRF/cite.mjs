import { runTransform } from '../../../../../packages/core/src/transforms/registry.ts';
const cases = {
 'strip-citations': ['See [text][1] and [1] again.\n\n[1]: http://x.com\n', 'Text.[1] More[2][3] and [a](http://x/[1]) and `[1]`.\n', 'arr[1] and x[0] = y[2];\n', '[Smith 2020] said [1, 2] and [^1].\n\n[^1]: n\n', '[1]\n[1]: http://x.com "t"\n', '- [1] item\n- [ ] task\n'],
 'strip-bold': ['**a** __b__ ***c*** a**b**c **`x`** [**l**](u) 2**3**4\n', '**a\nb**\n', '* * *\n**not closed\n'],
 'strip-emoji': ['a 😀 b 👍🏽 c 🏳️‍🌈 d ❤️ e © f ™ 1️⃣ #️⃣\n', '[😀](http://x/😀) `😀` <http://x/😀>\n'],
 'strip-hr': ['a\n\n---\n\nb\n', 'Title\n---\n', '***\n- - -\n___\n', '- a\n- - -\n'],
 'collapse-blank': ['a\n\n\n\nb\n\n\n', '\n\n\na\n', '> a\n>\n>\n> b\n', 'a\n   \n \n\nb\n'],
 'straight-punct': ['“a” ‘b’ — … – x\n', '[“a”](http://x/“) <http://x/“>\n'],
 'smart-punct': ['"a" \'b\' -- --- ... it\'s 5\'10" [x]("y") <http://x/"a">\n', 'http://x.com/a"b"c and "https://x.com/a"\n', '(c) (tm) 1/2 x --- y -- z\n'],
};
for (const [id, list] of Object.entries(cases)) for (const s of list) console.log(id.padEnd(15), JSON.stringify(s), '\n               ->', JSON.stringify(runTransform(id, s)));
