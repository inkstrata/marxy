import { test } from 'node:test';
import { FILE_TYPES } from '../../../../../packages/core/src/index.ts';
import { kindQuery, answersKinds } from '../../../../../apps/desktop/src/palette/kind-words.ts';
test('registry vs words', () => {
  const mk = (path: string): any => ({ path: '/r/' + path, root: '/r', title: path, headings: [], mtimeMs: 0, size: 1, kind: 'text' });
  const q = (w: string) => kindQuery(w)!;
  const byViewer: Record<string,string> = { audio: 'audio', video: 'video', image: 'image', sheet: 'sheet', font: 'font', mail: 'mail', archive: 'archive', sqlite: 'sqlite', book: 'epub', pdf: 'pdf' };
  for (const t of FILE_TYPES) {
    for (const ext of t.match.ext ?? []) {
      const word = byViewer[t.viewer as string];
      if (word && !answersKinds(mk(`a.${ext}`), q(word))) console.log('MISS', word, 'for .' + ext, `(viewer ${t.viewer}, id ${t.id})`);
    }
  }
  for (const [path, w] of [['x.jsonl','json'],['x.geojson','json'],['x.yml','yaml'],['x.mdx','md'],['x.markdown','markdown'],['x.mdown','md'],['x.ppt','deck'],['x.odt','docx'],['x.rtf','docx'],['x.tsv','csv'],['x.ods','sheet'],['x.ipynb','notebook'],['x.sqlite3','sqlite'],['x.db','sqlite'],['x.key','deck'],['x.tgz','archive'],['x.tar.gz','archive'],['x.7z','zip'],['x.eml','mail'],['x.msg','mail'],['x.mbox','mail'],['x.out','log'],['x.log.1','log'],['x.txt','log']] as const) {
    console.log(w.padEnd(9), path.padEnd(12), answersKinds(mk(path), q(w)));
  }
});
