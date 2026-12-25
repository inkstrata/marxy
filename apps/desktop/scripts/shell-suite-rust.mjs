// The page's half of src-tauri/src/shell_suite.rs, which starts this file: the app's shell (../src/shell/tauri.ts) as it ships, its
// `invoke` sent to that test as frames on stdout and answered on stdin by the real commands over real files. Runs every
// case of ../test/support/shell-promises.ts, says each on stderr, and exits 1 when one is broken. Not run by hand: `cargo test shell_suite`.
import { promises as fs, realpathSync } from 'node:fs';
import { dirname, join } from 'node:path';

const [casesDir, ownDir] = process.argv.slice(2);
const slashed = (path) => (process.platform === 'win32' ? path.replaceAll('\\', '/') : path);

// stdout carries the frames, so what the shell says to the console goes with the report.
for (const say of ['log', 'info', 'debug']) console[say] = console.error;

let nextId = 1;
const waiting = new Map();
const callbacks = new Map();
const listeners = new Map();

function send(header, body = new Uint8Array()) {
  const head = Buffer.from(JSON.stringify(header));
  const lengths = [Buffer.alloc(4), Buffer.alloc(4)];
  lengths[0].writeUInt32LE(head.length);
  lengths[1].writeUInt32LE(body.length);
  process.stdout.write(Buffer.concat([lengths[0], head, lengths[1], body]));
}

const ask = (header, body) =>
  new Promise((resolve) => {
    const id = nextId++;
    waiting.set(id, resolve);
    send({ id, ...header }, body);
  });

let pending = Buffer.alloc(0);
process.stdin.on('data', (chunk) => {
  pending = Buffer.concat([pending, chunk]);
  for (;;) {
    if (pending.length < 4) return;
    const head = pending.readUInt32LE(0);
    if (pending.length < 8 + head) return;
    const body = pending.readUInt32LE(4 + head);
    if (pending.length < 8 + head + body) return;
    const header = JSON.parse(pending.subarray(4, 4 + head).toString());
    const bytes = Uint8Array.from(pending.subarray(8 + head, 8 + head + body));
    pending = pending.subarray(8 + head + body);
    if (header.event !== undefined) {
      for (const [id, l] of [...listeners]) if (l.event === header.event) callbacks.get(l.handler)?.({ event: header.event, id, payload: header.payload });
      continue;
    }
    waiting.get(header.id)?.({ ...header, bytes });
    waiting.delete(header.id);
  }
});

// The test is gone, so nobody hears the rest.
process.stdin.on('end', () => process.exit(1));

// What `@tauri-apps/api` finds in the webview.
const internals = {
  async invoke(cmd, args = {}, options) {
    if (cmd === 'plugin:event|listen') {
      const id = nextId++;
      listeners.set(id, args);
      return id;
    }
    if (cmd === 'plugin:event|unlisten') return void listeners.delete(args.eventId);
    const raw = args instanceof Uint8Array;
    const answer = await ask({ cmd, raw, args: raw ? null : args, headers: options?.headers ?? {} }, raw ? args : undefined);
    if ('error' in answer) throw answer.error;
    return answer.raw ? answer.bytes.buffer : answer.value;
  },
  transformCallback(callback) {
    const id = nextId++;
    callbacks.set(id, callback);
    return id;
  },
  unregisterCallback: (id) => callbacks.delete(id),
  convertFileSrc: (path, protocol) => (process.platform === 'win32' ? `http://${protocol}.localhost/${encodeURIComponent(path)}` : `${protocol}://localhost/${encodeURIComponent(path)}`),
};
globalThis.window = {
  __TAURI_INTERNALS__: internals,
  __TAURI_EVENT_PLUGIN_INTERNALS__: { unregisterListener: (_event, id) => listeners.delete(id) },
};
globalThis.fetch = async (url, { headers } = {}) => {
  const answer = await ask({ fetch: url, range: headers?.Range });
  return { status: answer.status, ok: answer.status >= 200 && answer.status < 300, arrayBuffer: async () => answer.bytes.buffer };
};

const { shell } = await import('../src/shell/tauri.ts');
const { keeps, PROMISES } = await import('../test/support/shell-promises.ts');

const elsewhere = {
  async write(path, bytes) {
    await fs.mkdir(dirname(path), { recursive: true });
    await fs.writeFile(path, bytes);
  },
  remove: (path) => fs.rm(path),
  rename: (from, to) => fs.rename(from, to),
  read: async (path) => {
    const bytes = await fs.readFile(path).catch((e) => {
      if (e.code === 'ENOENT') return null;
      throw e;
    });
    return bytes && Uint8Array.from(bytes);
  },
  names: (dir) => fs.readdir(dir),
  link: async (path, target) =>
    fs.symlink(target, path, (await fs.stat(target).catch(() => null))?.isDirectory() ? 'dir' : 'file').then(
      () => true,
      (e) => {
        if (e.code === 'EPERM' && process.platform === 'win32') return false;
        throw e;
      },
    ),
};

const only = process.env.MARXY_SUITE_ONLY;
let kept = 0;
// Said last, where the end of a long log shows them.
const broken = [];
for (const [i, promised] of PROMISES.entries()) {
  if (only && !promised.name.includes(only)) continue;
  const dir = join(casesDir, String(i));
  await fs.mkdir(dir);
  try {
    const why = await keeps(promised, { shell, folder: slashed(realpathSync.native(dir)), own: slashed(ownDir), elsewhere });
    kept++;
    process.stderr.write(`kept    ${promised.name}${why ? ` (not all of it was asked: ${why})` : ''}\n`);
  } catch (e) {
    broken.push(`BROKEN  ${promised.name}\n        ${e?.stack ?? JSON.stringify(e)}\n`);
  }
}
// Exits once the pipe has taken it: what is still being written to one is lost at an exit on Windows.
process.stderr.write(`${broken.join('')}${kept} promises kept, ${broken.length} broken\n`, () => process.exit(broken.length === 0 && kept > 0 ? 0 : 1));
