import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DESKTOP_ID, defaultTypes, entryTypes, execArg, installedEntry, layout, parseGioDefault, parseLinuxArgs, planDefaults, sectionEntries, withDefaults, withoutApp } from './installer-linux.mjs';

const tauri = new URL('../apps/desktop/src-tauri/', import.meta.url);

test('arguments: flags, values inline or apart, and errors', () => {
  const o = parseLinuxArgs(['--ref', 'agent/x', '--prefix=/opt/m', '--no-launch', '--no-defaults']);
  assert.equal(o.ref, 'agent/x');
  assert.equal(o.prefix, '/opt/m');
  assert.equal(o.launch, false);
  assert.equal(o.defaults, false);
  assert.equal(o.install, true);
  assert.equal(parseLinuxArgs(['--uninstall']).uninstall, true);
  assert.throws(() => parseLinuxArgs(['--ref']), /needs a value/);
  assert.throws(() => parseLinuxArgs(['--dmg']), /unknown argument/);
});

test('layout: ~/.local by default, XDG folders honoured, a prefix keeps everything under it', () => {
  const d = layout(null, { home: '/home/r', env: {} });
  assert.equal(d.bin, '/home/r/.local/bin/marxy');
  assert.equal(d.lib, '/home/r/.local/lib/Marxy');
  assert.equal(d.desktop, '/home/r/.local/share/applications/marxy.desktop');
  assert.equal(d.mimeapps, '/home/r/.config/mimeapps.list');
  const x = layout(null, { home: '/home/r', env: { XDG_DATA_HOME: '/d', XDG_CONFIG_HOME: '/c' } });
  assert.equal(x.mime, '/d/mime/packages/marxy.xml');
  assert.equal(x.mimeapps, '/c/mimeapps.list');
  assert.equal(layout('/opt/m', { home: '/home/r', env: { XDG_DATA_HOME: '/d' } }).icons, '/opt/m/share/icons/hicolor');
});

test('Exec: a plain path as is, anything else quoted and escaped as the desktop entry spec says', () => {
  assert.equal(execArg('/home/r/.local/bin/marxy'), '/home/r/.local/bin/marxy');
  assert.equal(execArg('/home/a b/marxy'), '"/home/a b/marxy"');
  assert.equal(execArg('/x/$y"z'), String.raw`"/x/\\$y\\"z"`);
  assert.equal(execArg('/x/100%'), '"/x/100%%"');
});

test('the bundled entry passes files, offers the table, and gets the installed path', () => {
  const template = readFileSync(new URL('linux/marxy.desktop', tauri), 'utf8');
  // What Tauri renders the template to.
  const bundled = template.replace('{{name}}', 'Marxy').replace('{{comment}}', 'A markdown reader').replace('{{exec}}', 'marxy').replace('{{icon}}', 'marxy');
  assert.doesNotMatch(bundled, /\{\{/);
  const entry = installedEntry(bundled, '/home/r/.local/bin/marxy');
  assert.match(entry, /^Exec=\/home\/r\/\.local\/bin\/marxy %F$/m);
  const table = JSON.parse(readFileSync(new URL('linux/mime-types.json', tauri), 'utf8'));
  assert.deepEqual(entryTypes(entry), Object.keys(table.types));
  assert.throws(() => installedEntry('[Desktop Entry]\nExec=marxy\n', '/b'), /%F/);
});

// The Linux bundle files each PNG under hicolor/<width>x<height>, with `@2` added for a name with `@2x`, which says
// the folder holds images at twice that size. A 256-pixel image named 128x128@2x lands in 256x256@2, where nothing
// asking for 256 pixels looks, so the list must also hold each size under its own name.
test('the bundle\'s icons are the sizes their names say, and the usual launcher sizes are there', () => {
  const conf = JSON.parse(readFileSync(new URL('tauri.conf.json', tauri), 'utf8'));
  const sizes = new Set();
  for (const name of conf.bundle.icon.filter(n => n.endsWith('.png'))) {
    const png = readFileSync(new URL(name, tauri));
    const [w, h] = [png.readUInt32BE(16), png.readUInt32BE(20)];
    const m = /(\d+)x(\d+)(@2x)?\.png$/.exec(name);
    if (m) assert.deepEqual([w, h], [Number(m[1]) * (m[3] ? 2 : 1), Number(m[2]) * (m[3] ? 2 : 1)], name);
    if (!m?.[3]) sizes.add(w);
  }
  for (const s of [32, 128, 256, 512]) assert.ok(sizes.has(s), `no ${s}-pixel icon under its own size`);
});

test('the default types are the Default-rank extensions\' types', () => {
  const conf = JSON.parse(readFileSync(new URL('tauri.conf.json', tauri), 'utf8'));
  const table = JSON.parse(readFileSync(new URL('linux/mime-types.json', tauri), 'utf8'));
  const d = defaultTypes(conf, table);
  for (const t of ['text/markdown', 'text/x-log', 'application/jsonl', 'text/x-patch']) assert.ok(d.includes(t), t);
  // Data files, notebooks and mail are offered, not taken: editors, Jupyter and mail clients keep them.
  for (const t of ['text/plain', 'application/json', 'application/pdf', 'image/png', 'application/x-ipynb+json', 'message/rfc822', 'application/yaml', 'application/toml']) assert.ok(!d.includes(t), t);
});

test('gio\'s answer: the default named, or none', () => {
  assert.equal(parseGioDefault('Default application for “text/plain”: org.gnome.TextEditor.desktop\nRegistered applications:\n\tfoo.desktop\n'), 'org.gnome.TextEditor.desktop');
  assert.equal(parseGioDefault('Default application for "image/png": org.gnome.Loupe.desktop\n'), 'org.gnome.Loupe.desktop');
  assert.equal(parseGioDefault('No default applications for “x/y”\n'), null);
});

test('the plan: the reader\'s choices stand, Default types go to Marxy, other handlers are pinned', () => {
  const plan = planDefaults({
    types: ['text/markdown', 'text/x-log', 'application/json', 'image/png', 'font/woff2', 'text/x-csrc'],
    defaults: ['text/markdown', 'text/x-log'],
    explicit: new Map([['text/x-log', 'org.gnome.TextEditor.desktop;']]),
    previous: new Map([['text/markdown', 'org.gnome.TextEditor.desktop'], ['application/json', 'firefox.desktop'], ['image/png', 'org.gnome.Loupe.desktop'], ['text/x-csrc', DESKTOP_ID]]),
  });
  assert.deepEqual([...plan], [
    ['text/markdown', `${DESKTOP_ID};`],
    ['application/json', 'firefox.desktop;'],
    ['image/png', 'org.gnome.Loupe.desktop;'],
  ]);
});

test('mimeapps.list: keys set in their section, the rest of the file kept', () => {
  const before = '# mine\n[Added Associations]\ntext/plain=a.desktop;\n\n[Default Applications]\nimage/png=b.desktop;\n\n[Removed Associations]\nx/y=c.desktop;\n';
  const after = withDefaults(before, new Map([['image/png', 'd.desktop;'], ['text/markdown', 'marxy.desktop;']]));
  assert.equal(after, '# mine\n[Added Associations]\ntext/plain=a.desktop;\n\n[Default Applications]\nimage/png=d.desktop;\ntext/markdown=marxy.desktop;\n\n[Removed Associations]\nx/y=c.desktop;\n');
  assert.deepEqual(sectionEntries(after, 'Default Applications'), new Map([['image/png', 'd.desktop;'], ['text/markdown', 'marxy.desktop;']]));
  assert.equal(withDefaults('', new Map([['a/b', 'm.desktop;']])), '[Default Applications]\na/b=m.desktop;\n');
  assert.equal(withDefaults('[Added Associations]\nq/r=z;\n', new Map([['a/b', 'm;']])), '[Added Associations]\nq/r=z;\n\n[Default Applications]\na/b=m;\n');
  assert.equal(withDefaults(before, new Map()), before);
});

test('uninstall takes Marxy out of the defaults and associations only', () => {
  const text = '[Default Applications]\ntext/markdown=marxy.desktop;\nimage/png=b.desktop;\ntext/x-log=marxy.desktop;e.desktop;\n[Added Associations]\ntext/plain=marxy.desktop;a.desktop;\n[Removed Associations]\nx/y=marxy.desktop;\n';
  assert.equal(withoutApp(text, DESKTOP_ID), '[Default Applications]\nimage/png=b.desktop;\ntext/x-log=e.desktop;\n[Added Associations]\ntext/plain=a.desktop;\n[Removed Associations]\nx/y=marxy.desktop;\n');
});
