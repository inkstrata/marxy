// Builds Marxy's .deb from a ref, keeps it, and installs its contents for this user under ~/.local (no root): the
// binary, its licences, the icons, the MIME package and a desktop entry, so Marxy is in the app grid, in "Open with"
// for every type it reads, and the default for the types tauri.conf.json ranks Default. The Linux counterpart of
// installer-macos.mjs. Run it as `pnpm work installer [-- <arguments>]`, which passes the workspace's paths; run
// alone it takes them from where this file is.
//   --ref <branch or commit>   what to build (default origin/main after a fetch, else main); main is merged in when
//                              the ref lacks it
//   --prefix <dir>             where to install (default ~/.local: bin/, lib/Marxy/ and share/)
//   --no-install               stop once the .deb is kept
//   --no-defaults              leave mimeapps.list alone (Marxy may then become the default for types it only offers)
//   --no-launch                install without opening the app
//   --uninstall                remove what an install wrote, and Marxy's entries in mimeapps.list; builds nothing
import { spawn, spawnSync } from 'node:child_process';
import { copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, readlinkSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, posix, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildFolderName, prepareSource } from './lib/build-ref.mjs';

export const DESKTOP_ID = 'marxy.desktop';
const HERE = dirname(fileURLToPath(import.meta.url));
const SRC_TAURI = ['apps', 'desktop', 'src-tauri'];

/** Parsed arguments; throws an Error with a message for a bad one. */
export function parseLinuxArgs(argv) {
  const o = { ref: null, prefix: null, install: true, defaults: true, launch: true, uninstall: false, repo: null, worktree: null, out: null, help: false };
  for (let i = 0; i < argv.length; i++) {
    const [flag, inline] = argv[i].startsWith('--') && argv[i].includes('=') ? argv[i].split(/=(.*)/s, 2) : [argv[i], null];
    const take = () => {
      if (inline !== null) return inline;
      const v = argv[++i];
      if (v === undefined || v.startsWith('-')) throw new Error(`${flag} needs a value`);
      return v;
    };
    switch (flag) {
      case '--ref': o.ref = take(); break;
      case '--prefix': o.prefix = take(); break;
      case '--no-install': o.install = false; break;
      case '--no-defaults': o.defaults = false; break;
      case '--no-launch': o.launch = false; break;
      case '--uninstall': o.uninstall = true; break;
      case '--repo': o.repo = take(); break;
      case '--worktree': o.worktree = take(); break;
      case '--out': o.out = take(); break;
      case '--help': case '-h': o.help = true; break;
      default: throw new Error(`unknown argument ${argv[i]}`);
    }
  }
  return o;
}

/** Where things go: `--prefix`, else ~/.local with share/ at $XDG_DATA_HOME when that is set. */
export function layout(prefix, { home = homedir(), env = process.env } = {}) {
  const root = posix.resolve(prefix ?? posix.join(home, '.local'));
  const data = prefix ? posix.join(root, 'share') : (env.XDG_DATA_HOME || posix.join(home, '.local', 'share'));
  return {
    bin: posix.join(root, 'bin', 'marxy'),
    // Tauri looks for resources in ../lib/<productName> beside the binary.
    lib: posix.join(root, 'lib', 'Marxy'),
    data,
    desktop: posix.join(data, 'applications', DESKTOP_ID),
    mime: posix.join(data, 'mime', 'packages', 'marxy.xml'),
    icons: posix.join(data, 'icons', 'hicolor'),
    mimeapps: posix.join(env.XDG_CONFIG_HOME || posix.join(home, '.config'), 'mimeapps.list'),
  };
}

/** A path as one argument of a desktop entry's Exec key (the spec's quoting, then the string value's escapes). */
export function execArg(path) {
  if (/^[A-Za-z0-9_/.+,:@=-]+$/.test(path)) return path;
  const quoted = `"${path.replace(/["`$\\]/g, c => `\\${c}`)}"`;
  return quoted.replaceAll('\\', '\\\\').replaceAll('%', '%%');
}

/** The bundled entry with its Exec pointed at the installed binary, so it works whatever the PATH. */
export function installedEntry(entry, bin) {
  if (!/^Exec=marxy( |$)/m.test(entry)) throw new Error('the bundled desktop entry has no Exec=marxy line');
  if (!/^Exec=marxy %F$/m.test(entry)) throw new Error('the bundled desktop entry does not pass files to Marxy (%F)');
  return entry.replace(/^Exec=marxy /m, `Exec=${execArg(bin)} `);
}

/** Types the entry offers (its MimeType key). */
export function entryTypes(entry) {
  return (/^MimeType=(.*)$/m.exec(entry)?.[1] ?? '').split(';').filter(Boolean);
}

/** The types Marxy is made the default for: those of the extensions tauri.conf.json ranks Default. */
export function defaultTypes(conf, table) {
  const typeOf = new Map(Object.entries(table.types).flatMap(([mime, exts]) => exts.map(e => [e, mime])));
  const exts = conf.bundle.fileAssociations.filter(a => a.rank === 'Default').flatMap(a => a.ext);
  return [...new Set(exts.map(e => typeOf.get(e)).filter(Boolean))];
}

/** The desktop id `gio mime <type>` names as the default, or null. */
export function parseGioDefault(text) {
  return /^Default application for .*?:\s*(\S+\.desktop)\s*$/m.exec(text)?.[1] ?? null;
}

const SECTION = /^\s*\[([^\]]+)\]\s*$/;

/** The keys of one mimeapps.list section, as written. */
export function sectionEntries(text, section) {
  const found = new Map();
  let inside = false;
  for (const line of text.split('\n')) {
    const s = SECTION.exec(line);
    if (s) inside = s[1] === section;
    else if (inside && /^[^#=\s][^=]*=/.test(line)) {
      const at = line.indexOf('=');
      found.set(line.slice(0, at).trim(), line.slice(at + 1).trim());
    }
  }
  return found;
}

/** `text` with `entries` (type → value) set in [Default Applications], every other line kept as it was. */
export function withDefaults(text, entries) {
  if (!entries.size) return text;
  const lines = text ? text.replace(/\n$/, '').split('\n') : [];
  const left = new Map(entries);
  let start = lines.findIndex(l => SECTION.exec(l)?.[1] === 'Default Applications');
  if (start < 0) {
    if (lines.length && lines.at(-1).trim()) lines.push('');
    lines.push('[Default Applications]');
    start = lines.length - 1;
  }
  let end = start + 1;
  while (end < lines.length && !SECTION.test(lines[end])) end++;
  for (let i = start + 1; i < end; i++) {
    const key = lines[i].includes('=') ? lines[i].slice(0, lines[i].indexOf('=')).trim() : null;
    if (key && left.has(key)) {
      lines[i] = `${key}=${left.get(key)}`;
      left.delete(key);
    }
  }
  // New keys go after the section's last key, before any blank lines that end it.
  let at = end;
  while (at > start + 1 && !lines[at - 1].trim()) at--;
  lines.splice(at, 0, ...[...left].map(([k, v]) => `${k}=${v}`));
  return `${lines.join('\n')}\n`;
}

/** `text` with `id` taken out of every value in [Default Applications] and [Added Associations]; a key left empty goes. */
export function withoutApp(text, id) {
  let section = null;
  const kept = [];
  for (const line of text.split('\n')) {
    const s = SECTION.exec(line);
    if (s) section = s[1];
    if (!s && (section === 'Default Applications' || section === 'Added Associations') && line.includes('=')) {
      const at = line.indexOf('=');
      const apps = line.slice(at + 1).split(';').map(a => a.trim()).filter(Boolean);
      if (apps.includes(id)) {
        const rest = apps.filter(a => a !== id);
        if (rest.length) kept.push(`${line.slice(0, at)}=${rest.join(';')};`);
        continue;
      }
    }
    kept.push(line);
  }
  return kept.join('\n');
}

/**
 * What to write to [Default Applications]. A type the user already chose for is left alone. A Default type becomes
 * Marxy's. Any other type that had a handler keeps it, written down: a desktop entry in the user's own folder comes
 * first among the apps for its types, so without the pin Marxy would quietly become the default for all of them.
 * A type nothing handled is left to Marxy.
 */
export function planDefaults({ types, defaults, explicit, previous, id = DESKTOP_ID }) {
  const plan = new Map();
  const isDefault = new Set(defaults);
  for (const type of types) {
    if (explicit.has(type)) continue;
    if (isDefault.has(type)) plan.set(type, `${id};`);
    else if (previous.get(type) && previous.get(type) !== id) plan.set(type, `${previous.get(type)};`);
  }
  return plan;
}

const step = m => console.log(`\n== ${m}`);
function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { stdio: 'inherit', ...opts });
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(' ')} failed (${r.status ?? r.signal ?? r.error?.message})`);
}
const has = cmd => spawnSync('sh', ['-c', `command -v ${cmd}`], { stdio: 'ignore' }).status === 0;
/** Runs a database refresh the desktop needs; a machine without the tool is told, not stopped. */
function refresh(cmd, args) {
  if (!has(cmd)) return console.log(`skipped ${cmd}: not installed`);
  run(cmd, args);
}

/** PIDs whose executable is `bin` (also once replaced, when the kernel marks it deleted). */
function pidsOf(bin) {
  const pids = [];
  for (const p of readdirSync('/proc').filter(n => /^\d+$/.test(n))) {
    try {
      const exe = readlinkSync(`/proc/${p}/exe`);
      if (exe === bin || exe === `${bin} (deleted)`) pids.push(Number(p));
    } catch {}
  }
  return pids;
}

function refuseIfRunning(bin) {
  if (pidsOf(bin).length) throw new Error(`${bin} is running: quit Marxy (it may be asking about unsaved changes), then run this again`);
}

/** Each type's default as GIO sees it now (GNOME's file manager asks GIO). */
function currentDefaults(types) {
  const found = new Map();
  if (!has('gio')) {
    console.log('gio is not installed: no previous defaults are known, so none are kept');
    return found;
  }
  for (const t of types) {
    const r = spawnSync('gio', ['mime', t], { encoding: 'utf8', env: { ...process.env, LC_ALL: 'C' } });
    const id = parseGioDefault(r.stdout ?? '');
    if (id) found.set(t, id);
  }
  return found;
}

function newestDebTree(bundleDir, since) {
  const dir = join(bundleDir, 'deb');
  if (!existsSync(dir)) return null;
  const debs = readdirSync(dir).filter(n => n.endsWith('.deb')).map(n => join(dir, n)).filter(p => statSync(p).mtimeMs >= since - 5000);
  const deb = debs.sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0];
  return deb ? { deb, data: join(deb.replace(/\.deb$/, ''), 'data') } : null;
}

function installFiles(data, L) {
  const usr = join(data, 'usr');
  // The binary is swapped in by a rename, so a half-copied file is never the one that runs.
  mkdirSync(dirname(L.bin), { recursive: true });
  copyFileSync(join(usr, 'bin', 'marxy'), `${L.bin}.installing`);
  run('chmod', ['755', `${L.bin}.installing`]);
  renameSync(`${L.bin}.installing`, L.bin);
  rmSync(L.lib, { recursive: true, force: true });
  cpSync(join(usr, 'lib', 'Marxy'), L.lib, { recursive: true });
  const icons = join(usr, 'share', 'icons', 'hicolor');
  for (const size of readdirSync(icons)) {
    const src = join(icons, size, 'apps', 'marxy.png');
    if (!existsSync(src)) continue;
    mkdirSync(join(L.icons, size, 'apps'), { recursive: true });
    copyFileSync(src, join(L.icons, size, 'apps', 'marxy.png'));
  }
  mkdirSync(dirname(L.mime), { recursive: true });
  copyFileSync(join(usr, 'share', 'mime', 'packages', 'marxy.xml'), L.mime);
}

function bundledEntry(data) {
  const dir = join(data, 'usr', 'share', 'applications');
  const name = readdirSync(dir).find(n => n.endsWith('.desktop'));
  if (!name) throw new Error(`no desktop entry in ${dir}`);
  return readFileSync(join(dir, name), 'utf8');
}

function refreshDesktop(L) {
  refresh('update-mime-database', [join(L.data, 'mime')]);
  refresh('update-desktop-database', [dirname(L.desktop)]);
  if (has('gtk-update-icon-cache') && existsSync(join(L.icons, 'index.theme'))) spawnSync('gtk-update-icon-cache', ['-q', '-t', L.icons], { stdio: 'ignore' });
}

function backUp(mimeapps) {
  const copy = `${mimeapps}.pre-marxy`;
  if (existsSync(mimeapps) && !existsSync(copy)) {
    copyFileSync(mimeapps, copy);
    console.log(`kept the previous list as ${copy}`);
  }
}

function uninstall(L) {
  step('Removing Marxy');
  refuseIfRunning(L.bin);
  const gone = [L.bin, L.lib, L.desktop, L.mime];
  if (existsSync(L.icons)) for (const size of readdirSync(L.icons)) gone.push(join(L.icons, size, 'apps', 'marxy.png'));
  for (const p of gone.filter(p => existsSync(p))) {
    rmSync(p, { recursive: true, force: true });
    console.log(`removed ${p}`);
  }
  refreshDesktop(L);
  if (existsSync(L.mimeapps)) {
    const text = readFileSync(L.mimeapps, 'utf8');
    const next = withoutApp(text, DESKTOP_ID);
    if (next !== text) {
      backUp(L.mimeapps);
      writeFileSync(L.mimeapps, next);
      console.log(`took ${DESKTOP_ID} out of ${L.mimeapps}; the other apps written there when Marxy was installed stay`);
    }
  }
  step('Done');
  return 0;
}

export function installerMain(argv) {
  const o = parseLinuxArgs(argv);
  if (o.help) {
    console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\nimport ')[0].replace(/^\/\/ ?/gm, ''));
    return 0;
  }
  if (process.platform !== 'linux') throw new Error('installer-linux: Linux only');
  const L = layout(o.prefix);
  if (o.uninstall) return uninstall(L);
  const repo = resolve(o.repo ?? join(HERE, '..'));
  const worktree = resolve(o.worktree ?? `${repo}-wt/app`);
  const outRoot = resolve(o.out ?? join(repo, 'builds'));

  step(`Preparing ${worktree}`);
  const src = prepareSource({ repo, worktree, ref: o.ref });

  step('Building the .deb (a cold Rust release build takes a while)');
  const desktop = join(worktree, 'apps', 'desktop');
  const started = Date.now();
  run('pnpm', ['build:web'], { cwd: desktop });
  run(join(desktop, 'node_modules', '.bin', 'tauri'), ['build', '--bundles', 'deb', '--', '--locked'], { cwd: desktop });
  const built = newestDebTree(join(worktree, ...SRC_TAURI, 'target', 'release', 'bundle'), started);
  if (!built || !existsSync(built.data)) throw new Error('no new .deb and data tree in the bundle folder');

  step('Checking the package');
  const entry = installedEntry(bundledEntry(built.data), L.bin);
  const types = entryTypes(entry);
  if (types.length < 100) throw new Error(`the desktop entry offers ${types.length} types; the bundle did not use linux/marxy.desktop`);
  for (const p of ['usr/bin/marxy', 'usr/lib/Marxy/LICENSE', 'usr/share/mime/packages/marxy.xml']) {
    if (!existsSync(join(built.data, p))) throw new Error(`the package has no ${p}`);
  }
  const version = /_(\d[^_]*)_/.exec(basename(built.deb))?.[1] ?? 'unknown';
  console.log(`${basename(built.deb)}: ${types.length} types offered`);

  const kept = join(outRoot, buildFolderName(new Date(), src.buildSha));
  mkdirSync(kept, { recursive: true });
  copyFileSync(built.deb, join(kept, basename(built.deb)));
  const lines = [
    `ref:       ${src.ref} (${src.refFull.slice(0, 7)})`,
    `main:      ${src.mainRef} (${src.mainFull.slice(0, 7)})`,
    `built:     ${src.buildSha}${src.buildSha !== src.refFull.slice(0, 7) ? ` (local merge of ${src.mainRef} into the ref)` : ''}`,
    `version:   ${version}`,
    `date:      ${new Date().toISOString()}`,
  ];
  writeFileSync(join(kept, 'BUILD.txt'), `${lines.join('\n')}\n`);
  console.log(`kept in ${kept}`);
  if (!o.install) {
    step('Done');
    return 0;
  }

  step(`Installing under ${dirname(dirname(L.bin))}`);
  refuseIfRunning(L.bin);
  // An entry from an earlier install would answer GIO for the types it lists; take it out before asking what each
  // type opens in without Marxy.
  let previous = new Map();
  if (o.defaults) {
    if (existsSync(L.desktop)) {
      rmSync(L.desktop);
      refresh('update-desktop-database', [dirname(L.desktop)]);
    }
    previous = currentDefaults(types);
  }
  installFiles(built.data, L);
  mkdirSync(dirname(L.desktop), { recursive: true });
  writeFileSync(L.desktop, entry);
  if (has('desktop-file-validate')) run('desktop-file-validate', [L.desktop]);
  refreshDesktop(L);
  console.log(`installed ${L.bin}, ${L.desktop} and ${relative(L.data, L.mime)}`);

  if (o.defaults) {
    step('Choosing defaults');
    const conf = JSON.parse(readFileSync(join(worktree, ...SRC_TAURI, 'tauri.conf.json'), 'utf8'));
    const table = JSON.parse(readFileSync(join(worktree, ...SRC_TAURI, 'linux', 'mime-types.json'), 'utf8'));
    const text = existsSync(L.mimeapps) ? readFileSync(L.mimeapps, 'utf8') : '';
    const plan = planDefaults({ types, defaults: defaultTypes(conf, table), explicit: sectionEntries(text, 'Default Applications'), previous });
    const mine = [...plan].filter(([, v]) => v === `${DESKTOP_ID};`).map(([k]) => k);
    if (plan.size) {
      backUp(L.mimeapps);
      mkdirSync(dirname(L.mimeapps), { recursive: true });
      writeFileSync(L.mimeapps, withDefaults(text, plan));
    }
    console.log(`Marxy is the default for ${mine.length ? mine.join(', ') : 'nothing new'}; ${plan.size - mine.length} other types keep the app they had`);
  }

  if (o.launch) {
    spawn(L.bin, [], { detached: true, stdio: 'ignore' }).unref();
    console.log(`opened ${L.bin}`);
  }
  step('Done');
  console.log(`installed ${src.buildSha}; the .deb is in ${kept}`);
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    process.exitCode = installerMain(process.argv.slice(2));
  } catch (e) {
    console.error(`installer: ${e.message}`);
    process.exitCode = 1;
  }
}
