// config.toml while Marxy runs: what Marxy last read or wrote there, and an edit made by anyone else taken as it comes, on
// the page and in Settings. The bytes are compared, so Marxy's own write is no news, and each look at the file takes its
// turn with the writes (reader-config.ts), so none is read half made. What does not read, or is empty for a moment, is
// looked at once more before it counts: an editor may be in the middle of its save. The settings last read stand until then,
// and for as long as the file is not TOML.
import { parseConfig, type Config } from '@marxy/theme';
import { heedLockdown } from '../lockdown-heed.ts';
import { notify, type NoticeInput } from '../notices/index.ts';
import type { RenderedView } from '../view/rendered-view.ts';
import { setColumnGuideChoice, setShowWhitespaceChoice } from '../source/view-aids.ts';
import { setLineNumbersChoice } from '../source/line-numbers.ts';
import type { AppShell } from '../app-types.ts';
import { inConfigTurn, keyWarnings, plainReason } from './reader-config.ts';
import { inferHomeFromConfig } from './user-theme.ts';
import { onWritten } from './written.ts';

/** How long a file that does not read is left to the program that is writing it before it is looked at again. */
const AGAIN_MS = 400;

export interface ConfigNow {
  readonly path: string;
  /** The file as Marxy last read or wrote it. */
  readonly bytes: Uint8Array;
  readonly exists: boolean;
  /** Why `bytes` say nothing (they are not TOML, or could not be read), or null. */
  readonly trouble: string | null;
  /** The bytes the settings in force are from: `bytes`, or the last that read. */
  readonly inForce: Uint8Array;
}

export interface ConfigFile {
  now(): ConfigNow;
  /** Reads the file now, and takes an edit nothing has told of. Never rejects. */
  look(): Promise<ConfigNow>;
  /** Called when the file is something else; `outside` when it was not Marxy that wrote it, and the page then has it already. */
  onChange(cb: (now: ConfigNow, outside: boolean) => void): () => void;
  /** Puts what `now` says and `before` did not on the page, as a launch would. */
  apply(before: Config, now: Config): Promise<void>;
}

export interface ConfigFileDeps {
  readonly shell: AppShell;
  readonly views: () => readonly RenderedView[];
  /** Every setting that is a value on the page (`applyAppConfig`). */
  readonly applyValues: (config: Config) => void;
  /** The theme `raw` names, started. */
  readonly startTheme: (raw: string | null, configPath: string) => Promise<void>;
  /** Says a notice; the app's own, when not given. */
  readonly say?: (n: NoticeInput) => unknown;
}

const sameBytes = (a: Uint8Array, b: Uint8Array): boolean => a.length === b.length && a.every((v, i) => v === b[i]);
const NONE = new Uint8Array();

export function createConfigFile(deps: ConfigFileDeps): ConfigFile & {
  /** What the launch read, or null when it could not. */
  began(read: { readonly path: string; readonly bytes: Uint8Array } | null): void;
  stop(): void;
} {
  const { shell, say = notify } = deps;
  const listeners = new Set<(now: ConfigNow, outside: boolean) => void>();
  let now: ConfigNow = { path: '', bytes: NONE, exists: false, trouble: null, inForce: NONE };
  let config = parseConfig(NONE).config;
  let warnings: readonly string[] = [];
  let again: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;

  const tell = (outside: boolean): void => {
    for (const cb of [...listeners]) cb(now, outside);
  };

  /** Takes `bytes` as the file; the settings in force are theirs when they read. Returns whether they do. */
  function take(path: string, bytes: Uint8Array, exists: boolean): boolean {
    const parsed = parseConfig(bytes, { home: inferHomeFromConfig(path) });
    if (parsed.parseError !== undefined) {
      now = { path, bytes, exists, trouble: `it is not valid TOML: ${parsed.parseError.split('\n', 1)[0]!.trim().replace(/\.$/, '')}`, inForce: now.inForce };
      return false;
    }
    now = { path, bytes, exists, trouble: null, inForce: bytes };
    config = parsed.config;
    warnings = parsed.warnings;
    // Every way the file arrives comes through here: the launch's read, Marxy's own write and an edit by anyone else.
    heedLockdown(shell, config);
    return true;
  }

  async function apply(before: Config, after: Config): Promise<void> {
    deps.applyValues(after);
    // A key that is absent speaks for nothing: the file's kind decides (the choices are `null`), whatever was chosen before.
    setLineNumbersChoice(after.lineNumbers ?? null);
    setShowWhitespaceChoice(after.showWhitespace ?? null);
    setColumnGuideChoice(after.columnGuide ?? null);
    try {
      const source = await import('../source/editor.ts');
      const editor = source.activeSourceEditor();
      if (editor) {
        const { resolveLineNumbers } = await import('../source/line-numbers.ts');
        const { resolveShowWhitespace } = await import('../source/view-aids.ts');
        editor.setLineNumbers(resolveLineNumbers(editor.buffer.path));
        // `setLineNumbers` records its argument as a choice; only the file's own word is one.
        setLineNumbersChoice(after.lineNumbers ?? null);
        source.setShowWhitespaceInView(editor.view, resolveShowWhitespace());
        await source.refreshColumnGuide(editor.view, editor.buffer.path);
      }
    } catch {
      /* no Source editor mounted: the next Source entry reads the choices */
    }
    const themeMoved = before.theme !== after.theme;
    if (themeMoved) await deps.startTheme(after.theme, now.path);
    const layoutMoved = themeMoved || before.size !== after.size || before.variant !== after.variant || before.typeset !== after.typeset || before.measure !== after.measure || before.chromeSize !== after.chromeSize;
    if (layoutMoved) await Promise.all(deps.views().map((view) => view.relayout()));
  }

  /** An edit by someone else, taken: on the page at once, a value a key does not take said, and Settings told. */
  function news(path: string, bytes: Uint8Array, exists: boolean): void {
    const before = config;
    const said = new Set(warnings);
    const stood = now.trouble === null;
    const held = now.bytes.length > 0;
    if (take(path, bytes, exists)) {
      void apply(before, config);
      // Marxy leaves the file empty itself, once the last setting is reset, and a launch finds it so: only one emptied by
      // another hand is said.
      if (held && bytes.length === 0) say({ kind: 'info', text: `config.toml is ${exists ? 'empty' : 'gone'} · every setting is at its default` });
      for (const text of keyWarnings(warnings)) if (!said.has(text)) say({ kind: 'refused', text });
    } else if (stood) sayTrouble();
    tell(true);
  }

  const sayTrouble = (): void => {
    say({ kind: 'refused', text: `config.toml cannot be read (${now.trouble}) · the settings as they were last read stand · fix the file and Marxy reads it again` });
  };

  async function lookNow(last: boolean): Promise<void> {
    clearTimeout(again);
    if (stopped || !shell.can.ownFolder) return;
    const path = (await shell.configPaths()).config;
    let bytes: Uint8Array = NONE;
    let exists = true;
    try {
      // A look, not a read the stale-write guard counts as seen: every write reads for itself.
      bytes = await (shell.peekFile ?? shell.readFile)(path);
    } catch (e) {
      if ((e as { code?: string } | null)?.code !== 'not-found') {
        if (!last) return lookAgain();
        if (now.trouble !== null) return;
        now = { ...now, path, trouble: plainReason(e, path) };
        sayTrouble();
        return tell(true);
      }
      exists = false;
    }
    if (stopped) return;
    const same = exists === now.exists && sameBytes(bytes, now.bytes);
    // The same bytes with a trouble that was the reading's own are news: the file can be read again.
    if (same && (now.trouble === null || now.inForce !== now.bytes)) return;
    if (!last && ((bytes.length === 0 && now.bytes.length > 0) || parseConfig(bytes).parseError !== undefined)) return lookAgain();
    news(path, bytes, exists);
  }

  function lookAgain(): void {
    again = setTimeout(() => void inConfigTurn(() => lookNow(true)).catch(() => undefined), AGAIN_MS);
  }

  const offWritten = onWritten(({ path, before, after }) => {
    if (path !== now.path || stopped) return;
    // Someone else's edit was under this write and is in what it left: the page takes the whole of it.
    if (!sameBytes(before, now.bytes)) return news(path, after, true);
    take(path, after, true);
    tell(false);
  });

  return {
    now: () => now,
    async look() {
      await inConfigTurn(() => lookNow(false)).catch(() => undefined);
      return now;
    },
    onChange(cb) {
      listeners.add(cb);
      return () => void listeners.delete(cb);
    },
    apply,
    began(read) {
      if (read !== null) take(read.path, read.bytes, read.bytes.length > 0);
      else if (shell.can.ownFolder) now = { ...now, exists: true, trouble: 'the file could not be opened' };
    },
    stop() {
      stopped = true;
      clearTimeout(again);
      offWritten();
    },
  };
}
