import { readTyped, parentOf, plainPath } from '../../../../../apps/desktop/src/explorer/model.ts';
for (const t of ['"C:\\Users\\i\\Dev"', "'/home/a b'", '  /tmp/x  ', 'C:', 'C:\\', '\\\\server\\share\\dir', '~', '~/x', '~other/x', 'file:///tmp/a%20b', '/tmp/a\u0000b', '..', './x', 'a/b', 'C:Users', '/', '//', '/tmp//x/', 'D:/a/../b'])
  console.log(JSON.stringify(t), '=>', JSON.stringify(readTyped(t, '/home/i')));
for (const p of ['C:/', 'C:/a', '/', '/a', '//srv/share', '//srv/share/a']) console.log('parentOf', p, parentOf(p));
