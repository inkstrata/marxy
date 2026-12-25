// What a file is, decided as it opens: the reader's rules and choices, the kind put on the pane, and whether it opens in Source.
// Part of `createOpenPath` (open.ts): its state is the one object in open-state.ts, read at call time.
import { KIND_HEAD_BYTES, type DetectResult, readsAsPage } from '@marxy/core';
import { detectFileKind, emptyKindsEnvelope, ruleReadFor } from '@marxy/core/src/kind/show-as.ts';
import { fileTypeFor } from '@marxy/core/src/kind/registry.ts';
import { parseConfig } from '@marxy/theme';
import { setPaneKind } from '../pane/dom.ts';
import { landingModeForPath, landsInRead } from '../source/default-mode.ts';
import { sourceChosen } from '../read-as/source-choice.ts';
import { readKindsFile } from '../theme/app-config.ts';
import { inferHomeFromConfig } from '../theme/user-theme.ts';
import { readCertificates } from '@marxy/core/src/viewer/cert.ts';
import { isUntitled } from './untitled.ts';
import type { OpenCtx } from './open-state.ts';
import { type KindInputs } from './open-state.ts';

export function createKind(c: OpenCtx) {
  const { shell, view, config, doc } = c;
  const s = c.state;

  /**
   * The reader's `[[kind]]` rules (config.toml) and *show as* choices (kinds.json), for the file about to open.
   * Either missing, unreadable or unparsable is as if empty: the file opens by detection alone and the reader's
   * other files are not held up. Never rejects.
   */
  async function readKindInputs(): Promise<KindInputs> {
    const none: KindInputs = { rules: [], choices: emptyKindsEnvelope() };
    if (!shell.can.ownFolder) return none;
    try {
      const { config: configPath, data } = await shell.configPaths();
      const [rules, choices] = await Promise.all([
        configPath === ''
          ? []
          : shell.readFile(configPath).then(
              (bytes) => parseConfig(bytes, { home: inferHomeFromConfig(configPath) }).config.kindRules,
              () => [],
            ),
        readKindsFile(shell, data),
      ]);
      return { rules, choices };
    } catch {
      return none;
    }
  }

  /** Detects what `file` is from its first bytes and the reader's rules and choices, and puts it on the pane's root. */
  function detectFor(file: string, bytes: Uint8Array, inputs: KindInputs): DetectResult {
    // A scratch document is Markdown until it is named, so it is detected as the Markdown file it will be.
    return detectFileKind({ path: isUntitled(file) ? 'untitled.md' : file, head: bytes.subarray(0, KIND_HEAD_BYTES), rules: inputs.rules, choices: inputs.choices });
  }

  /** The kind on the pane now, as the rendered view reads it for `readingOf`. */
  const paneKindNow = (): string | null => doc.closest('[data-marxy-kind]')?.getAttribute('data-marxy-kind') ?? null;

  function applyKind(file: string, bytes: Uint8Array, inputs: KindInputs): DetectResult {
    const result = detectFor(file, bytes, inputs);
    s.detected = result;
    s.ruleRead = isUntitled(file) ? undefined : ruleReadFor(file, inputs.rules);
    setPaneKind(doc.closest('section.marxy-pane'), result.kind);
    return result;
  }

  /**
   * Whether `file` opens in Source: the matching rule's `read` (`true` opens Read, `false` Source), else
   * the landing mode of its type. A `.jsonl` opens in Source unless a rule says Read: its Read is the
   * derived transcript view when its kind is `transcript`. Code that lands in Read opens in Source again when the reader
   * put it there (`keptInSource`). A *show as* kind lands where that kind lands: Read, drawn as that kind.
   */
  function modeOfOpen(file: string, size: number): boolean {
    if (s.ruleRead === true) return false;
    if (s.ruleRead === false) return true;
    // Plain text found or chosen to be a log, a session or a patch opens on that kind's page, as a `.log` does.
    if (s.detected !== null && readsAsPage(file, s.detected.kind)) return false;
    if (keptInSource(file)) return true;
    return landingModeForPath(file, size) === 'source';
  }

  /** A certificate-named file whose bytes hold a private key: it always opens in Read, never remembered into Source. */
  function holdsKey(file: string, bytes: Uint8Array): boolean {
    if (fileTypeFor(file).id !== 'certificate') return false;
    const read = readCertificates(bytes);
    return read.ok && read.file.holdsKey;
  }

  /** Code the reader switched to Source (readings.json `source`), with no rule or log-like kind saying Read. */
  function keptInSource(file: string): boolean {
    if (s.ruleRead !== undefined || (s.detected !== null && readsAsPage(file, s.detected.kind))) return false;
    return landsInRead(file) && sourceChosen(file);
  }

  /**
   * Decides what `file` is, from its first bytes: the reader's *show as* beats a rule and a rule beats detection
   * (`detectFileKind`), and the pane's root is given the result.
   */
  async function decideKind(file: string, bytes: Uint8Array, inputs: Promise<KindInputs> = readKindInputs()): Promise<void> {
    applyKind(file, bytes, await inputs);
  }

  /**
   * The launch document's kind, decided before its first paint from what the pre-paint config read already
   * holds: the rules from its bytes, and kinds.json if that read, started beside the document's own, has finished.
   * A kinds.json still being read is not waited for: the kind is decided without it, and the
   * returned promise redecides once it arrives, unless the answer is the same or another document has opened.
   */
  function decideLaunchKind(file: string, bytes: Uint8Array): Promise<void> | null {
    const known = config.launchKindInputs();
    const first = applyKind(file, bytes, { rules: known.rules, choices: known.choices ?? emptyKindsEnvelope() });
    // applyKind read the rule's `read` from the same rules: the launch document's mode is decided with its kind.
    if (known.choices !== null) return null;
    return known.later.then((choices) => {
      if (s.detected !== first || s.closed) return;
      const next = detectFileKind({ path: file, head: bytes.subarray(0, KIND_HEAD_BYTES), rules: known.rules, choices });
      if (next.kind === first.kind) return;
      s.detected = next;
      setPaneKind(doc.closest('section.marxy-pane'), next.kind);
      void view.kindChanged();
    });
  }

  return { decideKind, decideLaunchKind, detectFor, holdsKey, keptInSource, modeOfOpen, paneKindNow, readKindInputs };
}
