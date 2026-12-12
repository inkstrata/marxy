import { test } from 'node:test';
import { kindQuery, answersKinds } from '../../../../../apps/desktop/src/palette/kind-words.ts';
test('plurals', () => {
  for (const w of ['pdf','pdfs','csv','csvs','zip','zips','json','jsons','yaml','yamls','docx','docxs','markdown','markdowns','md','mds','sqlite','audio','audios','videos','fonts','logs','mail','mails','sheet','sheets','deck','decks','epub','epubs','notebooks','archives','image','images','xlsx']) {
    console.log(w, kindQuery(`ragged ${w}`) === null ? 'NOT-A-KIND' : 'kind');
  }
});
