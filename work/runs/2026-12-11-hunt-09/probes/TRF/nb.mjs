import { runTransform } from '../../../../../packages/core/src/transforms/registry.ts';
for (const s of ['* one\n* two\n', '+ a\n+ b\n\ntext\n\n* c\n', '* one\n+ two\n- three\n', '1) a\n2) b\n', '* a\n  * b\n  * c\n', '- a\n\n  ```\n  * x\n  ```\n']) console.log(JSON.stringify(s), '->', JSON.stringify(runTransform('normalize-bullets', s)));
