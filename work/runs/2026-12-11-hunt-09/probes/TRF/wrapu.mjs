import { runTransform } from '../../../../../packages/core/src/transforms/registry.ts';
const L = 'alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi omicron pi rho sigma tau';
const cases = {
 hardbreak: 'first line  \nsecond line\\\nthird\n',
 list: '- item one\n  continues here\n- item two\n\n1. num\n   cont\n',
 quote: '> a quoted line\n> continues\n\nafter\n',
 table: '| a | b |\n|---|---|\n| x | y |\nafter table\n',
 heading: '# Title\nparagraph after heading\n',
 linkwrap: 'see [a long label\nthat wraps](http://x.com/a b) here\n',
 html: '<p>one\ntwo</p>\n\ntext\nmore\n',
 setext: 'Title\n=====\nbody\nmore\n',
 reflink: '[a]: http://x.com\ntext\nmore\n',
 inlinecode: 'text `code\nspans` more\nx\n',
 mathinline: 'text $a\n+ b$ more\nx\n',
 mathdisplay: 'para\n$$\na\n+ b\n$$\nafter\nmore\n',
 footnote: 'text[^1]\nmore\n\n[^1]: note\n    cont\n',
 task: '- [ ] one\n  more\n',
 thematic: 'a\n***\nb\n',
 long: L + ' ' + L + '\n',
 longlist: '- ' + L + ' ' + L + '\n',
 longquote: '> ' + L + ' ' + L + '\n',
 longcode: 'Use `' + 'x'.repeat(50) + ' ' + 'y'.repeat(40) + '` here\n',
 longlink: 'See [' + L + '](http://example.com/' + 'a'.repeat(90) + ') now\n',
 longmath: 'a $' + L.replace(/ /g,' + ') + '$ b\n',
};
for (const id of ['unwrap','wrap-80']) for (const [k, v] of Object.entries(cases)) {
  const o = runTransform(id, v); if (o !== v) console.log(id, k, JSON.stringify(v), '\n    ->', JSON.stringify(o));
}
