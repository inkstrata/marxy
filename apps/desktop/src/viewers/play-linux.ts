import type { Playable } from '../app-types.ts';

/** What the shell looks for in the input's `accept` (src-tauri/src/media_linux.rs). */
const TYPE = 'application/x-marxy-play-';
/** The shell answers at once; a player that waits for ever would say nothing. */
const ANSWER_MS = 10_000;

/**
 * `playFromDisk`, one file at a time: WebKit drops a picker opened while another waits for its answer, and says nothing of it.
 */
export function diskPlayer(): typeof playFromDisk {
  let last: Promise<unknown> = Promise.resolve();
  return (choose) => {
    const next = last.then(() => playFromDisk(choose));
    last = next.catch(() => undefined);
    return next;
  };
}

/**
 * Something to play from a file on the disk, on Linux. WebKitGTK's player reads no scheme of ours before 2.54.5, but it does
 * read a blob, and a blob of a chosen file stays on the disk and is read a part at a time. So `choose` has the shell give the
 * file to an input made for it: the input is found by its random mark, and the shell says no for a file that is not served.
 * No longer needed once WebKitGTK 2.54.5 is the oldest Marxy runs on.
 */
async function playFromDisk(choose: (mark: string) => Promise<void>): Promise<Playable> {
  const mark = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = TYPE + mark;
  input.hidden = true;
  document.body.append(input);
  let timer = 0;
  try {
    const chosen = new Promise<File>((resolve, reject) => {
      input.addEventListener('change', () => (input.files?.[0] ? resolve(input.files[0]) : reject(new Error('the file was not handed over'))));
      input.addEventListener('cancel', () => reject(new Error('the file was not handed over')));
      timer = window.setTimeout(() => reject(new Error('the file was not handed over in time')), ANSWER_MS);
    });
    // Refused, the choice is never made: the refusal is what the caller hears.
    chosen.catch(() => {});
    // Together: a shell that never answers must not hold the files behind this one for longer than the wait for a choice.
    const url = URL.createObjectURL(await Promise.race([choose(mark).then(() => chosen), chosen]));
    return { url, done: () => URL.revokeObjectURL(url) };
  } finally {
    window.clearTimeout(timer);
    input.remove();
  }
}
