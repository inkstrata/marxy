// The words for what this shell cannot do, said when it is pressed all the same: a row, a button or a menu drawn while the
// shell could stays on screen until its next drawing, and a press on it is refused in these words, never in silence.
import type { ShellNeed } from '@marxy/shell-api';

const WORDS: Readonly<Record<ShellNeed, string>> = {
  ownFolder: 'Marxy has no folder of its own here',
  watch: 'Marxy does not watch folders here',
  pick: 'Marxy has no file picker here',
  openLinks: 'Marxy does not open web or mail addresses here',
  openFiles: 'Marxy does not open files in other programs here',
  reveal: 'Marxy cannot show a file in its folder here',
  runPrograms: 'Marxy does not start programs here',
  readHistory: 'Marxy does not read a repository’s history here',
  fetchImages: 'Marxy does not load images from the network here',
  drawHtml: 'Marxy does not draw a document’s HTML here',
  runPages: 'Marxy does not run a page’s scripts here',
  menuBar: 'Marxy has no menu bar here',
};

/** The sentence: what the shell cannot do, then what came of the press (`plan.md was not opened`). */
export const notHere = (need: ShellNeed, came: string): string => `${WORDS[need]} · ${came}`;
