import { runTransform } from '../../../../../packages/core/src/transforms/registry.ts';
// What the sheet runs for a Source selection of lines 2-3 inside a fenced block: only the selected text.
for (const [id, s] of [['smart-punct','say("a" -- b);\nx = "q"...\n'], ['smart-punct','title: "T -- U"\n'], ['promote','# comment in code\n## two\n'], ['unwrap','line a\nline b\n'], ['upper','const a = "x";\n'], ['collapse-blank','a\n\n\n\nb\n']]) console.log(id, JSON.stringify(s), '->', JSON.stringify(runTransform(id, s)));
