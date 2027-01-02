// Reading a file and showing it: the one path every open takes from the shell's read to the view's first page.
// Part of `createOpenPath` (open.ts): its state is the one object in open-state.ts, read at call time.
import { keepBeforeOverwrite } from '../versions/recorder.ts';
import { Abandoned, readsAsPage, type Document } from '@marxy/core';
import { emptyKindsEnvelope } from '@marxy/core/src/kind/show-as.ts';
import { fileTypeFor, nameTypeOf, noteContent, noteSniffed, type ContentSignals } from '@marxy/core/src/kind/registry.ts';
import { setsPlainReading } from '@marxy/core/src/reading/index.ts';
import { LINES_READ_ONLY_FROM, linesTier } from '@marxy/core/src/reading/lines.ts';
import { buildNodeMapInSlices } from '../render/post.ts';
import { clearDismissForPath } from '../notices/blocked.ts';
import { clearNotices, notify, paneOf } from '../notices/index.ts';
import { isWebPage, landingModeForPath } from '../source/default-mode.ts';
import { yieldToEventLoop } from '../startup/yield.ts';
import { type RenderEvidence } from '../startup/measure.ts';
import type { Landing } from '../view/rendered-view.ts';
import type { FirstPart } from '../view/first-screen.ts';
import { bytesChosen } from '../read-as/bytes-choice.ts';
import { textTest } from '@marxy/core/src/viewer/bytes.ts';
import { beginWorking, LARGE_OPEN_BYTES, paintThenGo, readingWords } from '../render/working.ts';
import { encodedIo, textForGlance, textForStore } from './encoding.ts';
import { openDocumentStore, openUntitledStore, parserOfPath, type DocumentStore, type Preparsed } from './store.ts';
import { documentName, isUntitled, versionOf } from './untitled.ts';
import { isAppPage } from './page-address.ts';
import { editsOnlyInSource, entryGone, entrySignals, heldEntry, isArchiveEntry, LINES_READ_ONLY_WORDS, readOnlyStore } from './entries.ts';
import type { OpenOptions } from './open.ts';
import { TypedDuringOpen, type OpenCtx } from './open-state.ts';
import { viewerMemory } from './open-viewer.ts';
import { glanceStore, readGlance, sayCut, type GlanceFacts } from './open-glance.ts';

/** A document of at least this many bytes is read in slices while another pane is on screen; below it the work is a frame or less. */
const SLICED_BYTES = 64 * 1024;
/**
 * A document of at least this many bytes is read in slices even alone on screen. Its bytes say little of what its page
 * costs: a megabyte of short blocks (lists, quotes, tables) is half a million elements, and made whole it held the window
 * for seconds before its first text.
 */
const SLICED_ALONE_BYTES = 256 * 1024;
/** About how much of a large page is shown before the rest of it is made: some twenty screens of prose. */
const FIRST_PART_BYTES = 64 * 1024;

export function createReading(c: OpenCtx) {
  const { shell, view, persistence, index, trust, config, doc, ownsTitle, currentPath, paneHostOf, deps, newerAsked } = c;
  const s = c.state;

  /**
   * Read and render `file` through the `render` mark; cold-start paint runs after this.
   * A large document's idle chunks wait for `start`, so nothing is appended before first text.
   */
  async function readAndShow(
    file: string,
    at: number | undefined,
    start: Promise<unknown>,
    scratch?: OpenOptions['scratch'],
    kind: 'now' | 'keep' | 'launch' = 'now',
  ): Promise<RenderEvidence> {
    s.readStamp = null;
    s.settled = null;
    // A page of the app's own is no file: nothing is read, detected, marked opened or watched for it.
    if (isAppPage(file)) {
      s.claimedOpen = null;
      return c.viewer.showViewerFor(file, null, at);
    }
    // A file that opens in Source loads Source's code while the file is read, not after it.
    // A `[[kind]]` rule's `read` is known once the kind is decided, below; Source's code is warmed on the type's default.
    if (landingModeForPath(file) === 'source') view.warmSource(file);
    // The reader's rules and choices are read beside the file, not after it.
    const kindInputs = kind === 'now' ? c.kind.readKindInputs() : null;
    // config.toml is read beside the document, not after it (at launch, kinds.json starts with it).
    const applying = config.applyOnce(document.documentElement, { kinds: kind === 'launch' });
    const untitled = isUntitled(file);
    // A store kept warm from the last time this pane left the file: held from here, so nothing evicts it while the open runs.
    const glance = s.glance;
    const claimed = deps.stores && !glance && !untitled && !isArchiveEntry(file) && file !== currentPath() && !bytesChosen(file) ? deps.stores.claim(file) : null;
    s.claimedOpen = claimed;
    // Shown in another pane (or kept warm): its store is the document, unsaved edits and all, and is not read again.
    const shown = claimed ?? (glance ? null : deps.stores?.held(file)) ?? null;
    // Every open passes here (launch, a link, history, the restored layout, a drop): the shell reads only what the
    // reader opened, so it is told before the first read. A refusal is the read's to report.
    if (!untitled && !isArchiveEntry(file) && !glance && s.marked !== file) await shell.markOpened?.(file).catch(() => undefined);
    // Read as › Bytes: the floor's card and the bytes, never read whole, whatever another pane holds.
    if (!untitled && !isArchiveEntry(file) && bytesChosen(file)) {
      await applying;
      return c.viewer.showViewerFor(file, null, at);
    }
    let bytes: Uint8Array;
    let glanceCut: string | null = null;
    let glanceFacts: GlanceFacts = { size: null, cut: false, words: '' };
    if (glance) {
      // A glance reads the head on rest, nothing more: a name that says binary is the viewer's, as it is for any open.
      if (fileTypeFor(file).kind === 'binary') {
        await applying;
        return c.viewer.showViewerFor(file, null, at);
      }
      const kit = deps.kit?.() ?? null;
      if (!kit) throw new Error('A glance needs the explorer’s read on rest.');
      const read = await readGlance(kit, file, glance);
      // Decoded as the ordinary open decodes (a Latin-1 file reads as its text), but nothing is held or sniffed for the path: that
      // state is the whole file's, and cut bytes would misreport it.
      bytes = await textForGlance(shell, file, read.bytes, read.cut);
      glanceCut = read.cut ? read.words : null;
      glanceFacts = { size: read.size, cut: read.cut, words: read.words };
      // Bytes that are not text are the viewer's card, not a page of text.
      if (textTest(bytes.subarray(0, 8192)).nul > 0) {
        await applying;
        return c.viewer.showViewerFor(file, null, at);
      }
    } else if (shown && shown !== s.current) {
      if (claimed) {
        // Both asked: the mark is taken either way, and the kept stat let go.
        const marked = deps.stores!.takeUnseen(claimed);
        if ((await c.store.movedOnDisk(claimed, file)) || marked) await c.store.revalidate(claimed, file);
      }
      bytes = shown.snapshot().buffer.bytes;
    }
    // A scratch document is not on disk: its bytes are the ones it was handed, and nothing is read.
    else if (untitled) {
      if (!scratch) throw new Error('That new document is no longer open.');
      bytes = scratch.bytes;
    } else if (isArchiveEntry(file)) {
      // An archive's entry: its bytes are held in memory, read from the archive when the reader asked; the disk
      // is never asked for this path, and its kind is read from its name and its head as a file's would be.
      const entry = heldEntry(file);
      if (!entry) throw new Error(entryGone(file));
      const signals = entrySignals(file);
      noteContent(file, signals);
      if (fileTypeFor(file).kind === 'binary') {
        await applying;
        return c.viewer.showViewerFor(file, null, at);
      }
      // Read as a file on disk is: UTF-16 and other text that is not UTF-8 is held as UTF-8.
      bytes = await textForStore(shell, file, entry.bytes, signals);
      noteSniffed(file, bytes);
    } else {
      // What the head says the file is is read beside the file, not after it, and corrects its name before the kind,
      // the mode and the parse are decided. Without the shell's detection, or when it fails, the name alone decides.
      const detecting = shell.detectFiles?.([file]).then((found) => found[0] ?? null, () => null);
      // Taken before the read, so a file rewritten while the page is made differs from it when the watch starts.
      const stamping = c.store.statOf(file);
      s.readStamp = { file, stat: stamping };
      // The stamp comes back before the read goes out: a write between the two would be neither in the bytes nor in the stamp.
      const readFileAfterStamp = async (): Promise<Uint8Array> => {
        await stamping;
        return shell.readFile(file);
      };
      // A name that says binary, or says nothing, waits for the head first: bytes that are not text are never read whole
      // (a 2 GB file opens at once), and open as a page of the app's own. A certificate is PEM text or DER bytes: its head says which.
      const named = nameTypeOf(file);
      let signals: ContentSignals | null = null;
      if (detecting && (named === undefined || named.kind === 'binary' || named.id === 'certificate')) {
        signals = await detecting;
        noteContent(file, signals);
        if (fileTypeFor(file).kind === 'binary') {
          await applying;
          return c.viewer.showViewerFor(file, signals, at);
        }
        bytes = await readFileAfterStamp();
      } else if (!detecting && named?.kind === 'binary') {
        await applying;
        return c.viewer.showViewerFor(file, null, at);
      } else {
        bytes = await readFileAfterStamp();
        if (detecting) noteContent(file, (signals = await detecting));
      }
      // Text that is not UTF-8 is read as its BOM, a guess or the reader's choice says: the store holds it as UTF-8.
      bytes = await textForStore(shell, file, bytes, signals);
      // A name no row knows is read from its text when that is plainly XML or JSON.
      noteSniffed(file, bytes);
    }
    await applying;
    let lands: Landing | undefined = at;
    if (lands === undefined && !untitled && !glance) {
      const stored = persistence.storedFor(file, bytes.length, bytes);
      // As `restorePersistedPosition` lands it: a Source place is its line's block, a Rendered one keeps its fraction.
      if (stored) lands = stored.mode === 'source' ? stored.byteOffset : stored;
    }
    s.landing = typeof lands === 'number' ? lands : lands?.byteOffset;
    // A large file says so in the head while its page is made, and that is given the frame back between its slices so the
    // words paint and the window answers. Any document past SLICED_ALONE_BYTES is parsed, rendered and put in the page in
    // slices, and past SLICED_BYTES when another pane is on screen, before this pane's page is touched.
    const large = bytes.length >= LARGE_OPEN_BYTES;
    // From SLICED_ALONE_BYTES the open is read in slices, behind the last page: the head says so from there.
    if (large || bytes.length >= SLICED_ALONE_BYTES) {
      beginWorking(paneHostOf(), readingWords(bytes.length));
      await paintThenGo();
    }
    const slices = bytes.length >= SLICED_BYTES && (bytes.length >= SLICED_ALONE_BYTES || deps.sliced?.() === true);
    s.openedInSlices = slices;
    let preparsed: Preparsed | undefined;
    /** The page's first part, parsed ahead of the whole, which follows. */
    let ahead: { readonly part: Document; readonly whole: Promise<Document> } | undefined;
    /** The store the whole parse is for, once it is made: the parse stops when that is gone, and before then with this open. */
    let parsingFor: { readonly store: DocumentStore; readonly bytes: Uint8Array } | null = null;
    let parsedAs = '';
    // Plain prose, verse or a file as written never reads the Markdown parse in Read: the store makes it when
    // something asks (Source, the outline, a transform). One decode per kind asked about.
    const plainAsked = new Map<string | null, boolean>();
    const plainRead = (asKind: string | null): boolean => {
      if (untitled && versionOf(file) === null) return false;
      if (!plainAsked.has(asKind)) plainAsked.set(asKind, setsPlainReading(file, bytes, asKind));
      return plainAsked.get(asKind)!;
    };
    // The kind this open is about to put on the pane, worked out before it does.
    const kindAhead = async (): Promise<string | null> => {
      if (kindInputs) return c.kind.detectFor(file, bytes, await kindInputs).kind;
      if (kind === 'launch') {
        const known = config.launchKindInputs();
        return c.kind.detectFor(file, bytes, { rules: known.rules, choices: known.choices ?? emptyKindsEnvelope() }).kind;
      }
      return c.kind.paneKindNow();
    };
    // A file that opens in Source is not parsed here at all: its store parses when the AST is first read.
    // Only what the registry parses as Markdown is parsed in slices here: a `.jsonl` is the derived view in Read.
    // A store another pane holds is parsed only when it never was: Markdown read as lines and then asked to be shown
    // rendered (Show rendered) is parsed here in slices and handed to it, as its page would otherwise parse it whole.
    // This pane's own store, held by no other, closes with this open: the file is parsed for the store made in its place.
    // Nothing of this page is made for an open the reader has already asked past.
    if (newerAsked()) throw new Abandoned();
    const heldNow = deps.stores?.held(file) ?? null;
    const holding = heldNow && !(heldNow === s.current && (deps.stores?.views(heldNow) ?? 0) <= 1) ? heldNow : null;
    if (
      slices &&
      landingModeForPath(file, bytes.length) !== 'source' &&
      parserOfPath(file) === 'markdown' &&
      (!holding || !holding.parsed()) &&
      !(await kindAhead().then((ahead) => plainRead(ahead) || readsAsPage(file, ahead)))
    ) {
      const parsing = holding ? holding.snapshot().buffer.bytes : bytes;
      const stopped = (): boolean =>
        // unfolded: whether the bytes the parse was asked for are still held: compared, never shown
        s.closed || (parsingFor ? s.current !== parsingFor.store || parsingFor.store.snapshot().buffer.bytes !== parsingFor.bytes : newerAsked());
      // A place far down the page is reached by the whole of it: the first part is for a page read from near its top.
      const size = Math.max(FIRST_PART_BYTES, (s.landing ?? 0) + FIRST_PART_BYTES / 2);
      const parsed = holding || untitled ? await c.parse.parseLarge(parsing, file, stopped) : await c.parse.parseFromFirst(parsing, file, size, stopped);
      if ('part' in parsed) {
        ahead = parsed;
        parsedAs = `worker first=${parsed.part.src.end}`;
      } else {
        const { ast } = parsed;
        parsedAs = parsed.as;
        const made = { ast, nodeMap: await buildNodeMapInSlices(ast, yieldToEventLoop, undefined, stopped) };
        if (s.closed) throw new Error('closed while the document was read');
        if (!holding) preparsed = made;
        else if (!holding.parsed()) holding.takeParse(parsing, made);
      }
    }
    // Typing that arrived while this was read is the one thing the landing must not tear down unasked (open.ts asks).
    if (c.store.typedSinceAsked()) throw new TypedDuringOpen();
    // Source, if it shows, stays on screen with the old text until the next document's page replaces it.
    c.store.teardownDocument(true, s.keepLeaving && file !== currentPath());
    // The kind is decided here, once per open, from the file's own first bytes (`decideKind`), before the page is
    // touched. A reload of this document never comes back through here; only an open does. `rejoin` shows the same
    // document again and keeps its kind. The launch's document is decided from the reads the pre-paint config
    // read already made, without waiting for any that is still out (`decideLaunchKind`).
    if (kindInputs) await c.kind.decideKind(file, bytes, kindInputs);
    else if (kind === 'launch') s.launchRedecide = c.kind.decideLaunchKind(file, bytes);
    // A glance is only read: it never opens in Source, whose editor takes typing the store would then have to refuse.
    const opensInSource = !glance && c.kind.modeOfOpen(file, bytes.length) && !c.kind.holdsKey(file, bytes);
    s.openedInSource = opensInSource;
    // A JSONL session in Read is the derived view: no Markdown parse is made for it unless something asks for one.
    const derivedRead = !opensInSource && /\.jsonl$/i.test(file) && s.detected?.kind === 'transcript';
    s.scratchLabel = untitled ? scratch?.label : undefined;
    s.scratchSaveIn = untitled ? scratch?.saveIn : undefined;
    clearDismissForPath(file);
    await shell.mark('file_read', Date.now(), `bytes=${bytes.length}`);
    // The open transition: the store copies the bytes, parses them once and starts an empty
    // history with `disk` as read. The page renders from its snapshot and follows it from here on.
    let parsedHere = false;
    // A kind the reader chose (Show as, a rule) may ask for plain text to be read as Markdown; plain text found or chosen to
    // be a log, a session or a patch is parsed as that kind's code.
    const chosen = s.detected !== null && (s.detected.reasons.find((r) => r.decisive)?.tier === 1 || readsAsPage(file, s.detected.kind)) ? s.detected.kind : undefined;
    const plainLazy = !opensInSource && !derivedRead && plainRead(c.kind.paneKindNow());
    // Decided once, from the kind just put on the pane: the page reads the same attribute when it asks for its reading.
    const asLines = !untitled && linesTier(file, bytes, c.kind.paneKindNow()) !== null;
    const make = (): DocumentStore => {
      parsedHere = true;
      const io = encodedIo({
        writeFileAtomic: (path: string, written: Uint8Array, expected?: Uint8Array) => shell.writeFileAtomic(path, written, expected),
        recordRead: shell.recordRead ? (path: string, read: Uint8Array) => shell.recordRead?.(path, read) : undefined,
        peekFile: shell.peekFile ? (path: string) => shell.peekFile!(path) : undefined,
        beforeOverwrite: (path: string, replacing: Uint8Array) => keepBeforeOverwrite(path, replacing),
        beforeSave: deps.beforeSave,
        writeFileNew: (path: string, written: Uint8Array) => shell.writeFileNew(path, written),
      }, shell, file);
      if (untitled) return openUntitledStore(io, file, bytes);
      const made = openDocumentStore(io, file, bytes, preparsed, { lazy: opensInSource || derivedRead || plainLazy || ahead !== undefined, chosen });
      if (isArchiveEntry(file)) return readOnlyStore(made, (text) => notify({ kind: 'refused', text }, { pane: paneOf(doc) }));
      if (glance) return glanceStore(made, doc, glanceFacts);
      return asLines && bytes.length >= LINES_READ_ONLY_FROM ? editsOnlyInSource(made, () => notify({ kind: 'refused', text: LINES_READ_ONLY_WORDS, transient: true }, { pane: paneOf(doc) })) : made;
    };
    // A glance's store is never the registry's: a pane asking for the whole file must not be handed a cut one.
    // The store taken for this open lost the name to another document while the page was made ready: that one is shown.
    const lost = claimed !== null && deps.stores?.held(file) !== claimed;
    const opened = claimed && !lost ? claimed : deps.stores && !glance ? deps.stores.acquire(file, make) : make();
    if (lost) c.store.release(claimed);
    // A store another pane holds was parsed under the choice it was opened with: Show as is the file's, so it follows.
    if (!parsedHere && !untitled) await opened.rechoose(chosen);
    s.current = opened;
    s.claimedOpen = null;
    let first: FirstPart | undefined;
    // A store made elsewhere meanwhile (`acquire`) is not waiting for this parse.
    if (ahead && parsedHere) {
      parsingFor = { store: opened, bytes: opened.snapshot().buffer.bytes }; // unfolded: the bytes the parse is asked for
      first = c.parse.firstPartOf(opened, ahead);
    }
    // A change heard since the claim (no view could show it) is read before the page is made from the store.
    if (claimed) while (deps.stores!.takeUnseen(claimed)) await c.store.revalidate(claimed, file);
    if (slices) await yieldToEventLoop();
    // One parse for a file however many panes show it: a pane that shares the store makes none.
    if (parsedHere) await shell.mark('parsed', Date.now(), preparsed || first ? parsedAs : undefined);
    // A different document starts with no notices in this pane; another pane's are its own.
    clearNotices(paneOf(doc));
    if (glanceCut !== null) sayCut(doc, glanceCut);
    // A text file whose Read is a page of the app's own (an SVG's image page, a message, an RTF document, a web page): its viewer, over the
    // store's own bytes. A web page shown as a kind is drawn as that kind; one whose HTML the reader trusted has it drawn in
    // the page itself, sanitised, which is what the grant allows.
    const webPage = !untitled && isWebPage(file) && s.detected?.reasons.find((r) => r.decisive)?.tier !== 1 && !(await trust.load().then(() => trust.grantsFor(file).html));
    const textViewer =
      !untitled && (fileTypeFor(file).viewer === 'image' || fileTypeFor(file).viewer === 'mail' || fileTypeFor(file).id === 'rtf' || fileTypeFor(file).id === 'certificate' || webPage)
        ? await (await import('../viewers/index.ts')).createViewer({ shell, path: file, signals: null, paneHost: paneHostOf(), text: () => opened.snapshot().buffer.bytes, remember: viewerMemory(c, file), trust, kit: deps.kit?.() ?? undefined })
        : undefined;
    if (s.current !== opened) {
      textViewer?.destroy();
      throw new Error('the document was replaced while its page was made');
    }
    // The view renders from the store's snapshot and follows it from here on.
    const evidence = await view.show(opened, {
      at: lands,
      start,
      sliced: slices,
      aborted: newerAsked,
      source: opensInSource,
      viewer: textViewer,
      first,
      onMounted: () => {
        s.pageIn?.();
        const tell = (): void => {
          for (const follow of [...s.followers]) follow(opened);
        };
        // The outline, the links and the rest are read from the whole parse: told again when the store has it.
        void view.coming()?.then(() => {
          if (!s.closed && s.current === opened) tell();
        });
        // The panel's cards read the whole of a large page: they are drawn after its first screens have painted.
        if (large)
          void paintThenGo().then(() => {
            if (!s.closed && s.current === opened) tell();
          });
        else tell();
      },
    });
    if (ownsTitle()) document.title = `${untitled ? documentName(file) : file.split('/').pop()} — Marxy`;
    // A file read as lines is never parsed behind its page: the parse of a file that size is what the lines spare.
    if (parsedHere && plainLazy && bytes.length >= SLICED_BYTES && parserOfPath(file, chosen) === 'markdown' && !asLines) void c.parse.parseBehind(opened, file);
    return evidence;
  }

  return { readAndShow };
}
