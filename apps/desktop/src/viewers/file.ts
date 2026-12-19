// What a viewed file is, gathered before its page is drawn: its size and date, its head (never the whole file), what the
// head said, the registry's row, and the sentences the file card and the Reading card say of it.
import { fileTypeFor, guessedFromBytes, nameTypeOf, type ContentSignals, type FileType, type FileTypeRow } from '@marxy/core/src/kind/registry.ts';
import { magicOf, textTest, type Magic } from '@marxy/core/src/viewer/bytes.ts';
import { extensionOf } from '@marxy/core/src/index-model/paths.ts';
import { imageFormatOf } from '@marxy/core/src/viewer/image-facts.ts';
import type { ImageFacts } from '@marxy/shell-api';
import type { AppShell } from '../app-types.ts';
import { languageName } from '../frame/model/facts.ts';
import { guessLines, guessVerdict, judgeName, readingOfHead, rowNoun, rowVerdict, sizeWords, type NameGuesses } from '@marxy/core';

/** How much of the head is read for the card: the text test's window and any magic past the first sector. */
export const VIEW_HEAD_BYTES = 4096;

export interface ViewedFile {
  readonly path: string;
  readonly size: number;
  readonly mtimeMs: number | null;
  /** When the file was made, where the platform says; null where it does not. */
  readonly createdMs: number | null;
  /** The first bytes, at most `VIEW_HEAD_BYTES`. */
  readonly head: Uint8Array;
  readonly signals: ContentSignals | null;
  /** The registry's row after the head corrected the name. */
  readonly row: FileType;
  /** What the name alone said. */
  readonly named: FileTypeRow | undefined;
  /** The reading was found from the bytes when the name said nothing. */
  readonly guessed: boolean;
  readonly magic: Magic | null;
  /** What the name alone suggests, for a file the registry has no row for and whose bytes name no kind; loaded when needed. */
  readonly guess?: NameGuesses | null;
  /** The table holds the name and the bytes say a kind its formats are not: the name and the bytes disagree. */
  readonly clash?: boolean;
}

/** The file at `path`, from its stat and its head; `bytes` when the page already holds them (a text file's store). */
export async function gatherFile(shell: AppShell, path: string, signals: ContentSignals | null, bytes?: Uint8Array): Promise<ViewedFile> {
  const [stat, head] = await Promise.all([
    shell.stat(path).catch(() => null),
    bytes ? Promise.resolve(bytes.subarray(0, VIEW_HEAD_BYTES)) : shell.readHead(path, VIEW_HEAD_BYTES),
  ]);
  const magic = magicOf(head);
  const named = nameTypeOf(path);
  // The name guesses only for a file that is not text and whose bytes name no kind of their own (a container's bytes are shared by
  // many names, so the name still decides there). The table is loaded here, the first time a card needs it.
  const binary = signals ? signals.class === 'binary' : textTest(head).nul > 0;
  const judged = !named && binary ? await judgeName(path, head) : null;
  const guess = judged?.guess ?? null;
  return {
    path,
    size: bytes?.length ?? stat?.size ?? head.length,
    mtimeMs: stat?.mtimeMs ?? null,
    createdMs: stat?.createdMs ?? null,
    head,
    signals,
    row: fileTypeFor(path),
    named,
    guessed: guessedFromBytes(path) && !guess && !judged?.clash,
    magic,
    guess,
    clash: !!judged?.clash && !!magic && magic.len > 0,
  };
}

const FORMAT_NAMES: Readonly<Record<string, string>> = {
  png: 'PNG', jpeg: 'JPEG', gif: 'GIF', webp: 'WebP', avif: 'AVIF', bmp: 'BMP', ico: 'ICO', svg: 'SVG', tiff: 'TIFF', tga: 'TGA', exr: 'OpenEXR',
  hdr: 'Radiance HDR', qoi: 'QOI', jxl: 'JPEG XL', heic: 'HEIC', raw: 'camera RAW', pbm: 'PBM', pgm: 'PGM', ppm: 'PPM', pam: 'PAM',
  farbfeld: 'farbfeld', dds: 'DDS', psd: 'Photoshop (PSD)', svgz: 'SVGZ',
};

/** A format as the page names it: "JPEG", "WebP". */
export const formatName = (format: string): string => FORMAT_NAMES[format] ?? format.toUpperCase();

/** Formats whose bytes are shared by many kinds of name (a docx is a zip): the name decides these. */
const CONTAINERS: ReadonlySet<string> = new Set(['a zip archive', 'gzip', 'an MP4 container', 'a font', 'a font collection', 'Ogg']);

/** Rows whose card says what the file claims itself: the row's words stay, whatever the first bytes are called. */
const OWN_CARDS: ReadonlySet<string> = new Set(['program', 'shortcut']);

/** What the first bytes are, bare: "PNG", "WebP", "zip archive", "WebAssembly". Null when they name nothing. */
function bytesNoun(file: ViewedFile): string | null {
  const image = imageFormatOf(file.head);
  if (image) return formatName(image);
  if (!file.magic) return null;
  return file.magic.format === 'a GPT disk' ? 'GPT disk' : file.magic.format.replace(/^an? /, '');
}

/** A noun as a verdict: "PNG image" for a picture, the noun capitalised for anything else. */
function bytesVerdict(file: ViewedFile): string {
  const noun = bytesNoun(file) ?? 'Unknown kind';
  if (imageFormatOf(file.head) || file.magic?.format === 'a GPT disk') return `${noun} image`;
  return noun.charAt(0).toUpperCase() + noun.slice(1);
}

/** The name says one kind and the first bytes another: core's reading of the head says which (an entry in an archive is judged the same way). */
export function nameDisagrees(file: ViewedFile): boolean {
  if (file.clash) return true;
  return !!file.named && !file.guessed && !!file.magic && (() => {
    const r = readingOfHead(file.path, file.head);
    return r.disagrees || r.formatDiffers;
  })();
}

/** The first bytes name the kind, whatever the name says: a signature that is not a container's, or one the name contradicts. */
function bytesDecide(file: ViewedFile): boolean {
  // The table found the name right for these very bytes (a container its format lives in): the name decides.
  if (file.guess) return false;
  if (nameDisagrees(file)) return true;
  const m = file.magic;
  return !!m && m.len > 0 && !CONTAINERS.has(m.format) && !OWN_CARDS.has(file.row.id);
}

/** What the card leads with: the file's kind in the words a person uses ("PNG image", "Workbook", "Unknown kind"). */
export function verdictWords(file: ViewedFile, facts: ImageFacts | null): string {
  if (file.magic && bytesDecide(file)) return bytesVerdict(file);
  if (file.guess && !facts) return guessVerdict(file.guess);
  if (facts) return `${formatName(facts.format)} image`;
  if (file.row.id === 'binary' || file.row.kind !== 'binary') return file.magic ? bytesVerdict(file) : 'Unknown kind';
  return rowVerdict(file.row.id) ?? (file.magic ? bytesVerdict(file) : 'Unknown kind');
}

/**
 * Where the verdict came from, said once for the file card and the Reading card: what decided, and only that. Both
 * are said when they disagree, because then it matters. A file nothing names says why in the words of the surface.
 */
export function sourceWords(file: ViewedFile, on: 'card' | 'reading' = 'reading'): string {
  if (file.guessed) return 'from its first bytes (its name did not say)';
  if (nameDisagrees(file)) return `its name says .${extensionOf(file.path)}, its bytes say ${bytesNoun(file)}`;
  if (file.magic && bytesDecide(file)) return 'from its first bytes';
  if (file.named) return 'from its name';
  if (file.guess) return file.guess.candidates.length > 1 ? 'from its name, which several formats share' : 'from its name';
  if (file.magic) return 'from its first bytes';
  return on === 'card' ? 'not text, and nothing in its name or first bytes says more' : 'not text, and no format Marxy knows';
}

/** Rows of text the language id does not name well: their words are the kinds table's. */
const TEXT_ROWS: ReadonlySet<string> = new Set(['csv', 'jsonl', 'ipynb', 'eml', 'svg', 'certificate', 'rtf', 'log', 'diff', 'terminal']);

/**
 * What the app reads the file as, when the reader chose its bytes instead: "Markdown", "a PDF". Null for a file the app has
 * no reading for, which the unknown-file words cover.
 */
export function readsAsWords(file: ViewedFile): string | null {
  const { row } = file;
  if (row.id === 'unknown' || row.id === 'binary') return null;
  if (row.kind === 'binary') return rowNoun(row.id) ?? null;
  if (TEXT_ROWS.has(row.id)) return rowNoun(row.id) ?? null;
  if (row.id.startsWith('text')) return 'plain text';
  return row.lang ? languageName(row.lang) : languageName(row.id);
}

/**
 * The reasons behind the verdict, one sentence a line, for the card's *Why?*: what its first bytes are, what its name says,
 * and why it is not text. The bytes themselves are the first-bytes row's. `facts` is an image's, when it has them.
 */
export function whyLines(file: ViewedFile, facts: ImageFacts | null): string[] {
  const lines: string[] = [];
  const ext = extensionOf(file.path);
  const disagrees = nameDisagrees(file);
  const agrees = !disagrees && !file.guessed && !!ext && file.named?.kind === 'binary' && (file.named.viewer === 'image' || file.named.id === file.row.id);
  if (file.magic?.format === 'a GPT disk') lines.push('Its first sectors mark it as a GPT disk, a whole disk saved as one file.');
  else if (file.magic && file.magic.len > 0) lines.push(`Its first bytes are ${file.magic.name}${agrees ? ', and the name agrees' : ''}.`);
  else lines.push('Its first bytes match no format Marxy knows.');
  if (file.guessed) lines.push('The name has no extension, so the bytes decide.');
  else if (disagrees) lines.push(`The name ends in .${ext}, which says otherwise.`);
  else if (ext && file.named?.kind === 'binary') {
    if (!agrees) lines.push(`The name ends in .${ext}.`);
  } else if (file.guess) lines.push(...guessLines(file.guess)); // scale: one line per candidate of a name, a dozen at most
  else if (ext && !file.named) lines.push(`Nor does its name, .${ext}.`);
  else if (!ext) lines.push('The name has no extension.');
  if (!facts && (!file.magic || file.magic.len === 0) && file.magic?.format !== 'a GPT disk') {
    const t = textTest(file.head);
    if (t.nul > 0) lines.push(`It is not text: its first ${sizeWords(t.n)} hold bytes that text never does.`);
    else lines.push(`It is not text: ${Math.round(t.odd * 100)} % of its first ${sizeWords(t.n)} is not printable.`);
  }
  if (facts?.show === 'none' && facts.why) lines.push(facts.why);
  return lines;
}

/** "13 Oct 2026, 21:05". */
export function dateWords(ms: number | null): string {
  if (!ms) return 'unknown';
  const d = new Date(ms);
  const two = (n: number): string => String(n).padStart(2, '0');
  return `${d.getDate()} ${d.toLocaleString('en-GB', { month: 'short' })} ${d.getFullYear()}, ${two(d.getHours())}:${two(d.getMinutes())}`;
}

/** The size line: "48.0 KB · 49,152 bytes". */
export const sizeLine = (file: ViewedFile): string => sizeWords(file.size);

/** Kinds of file whose default program would run them: the card does not offer to open one (the shell refuses too). */
const PROGRAMS = new Set(['exe', 'dll', 'sys', 'ocx', 'com', 'bat', 'cmd', 'msi', 'msp', 'mst', 'scr', 'pif', 'cpl', 'ps1', 'psm1', 'psd1', 'vbs', 'vbe', 'js', 'jse', 'wsf', 'wsh', 'hta', 'lnk', 'url', 'reg', 'jar', 'appref-ms', 'application', 'gadget', 'msc', 'inf', 'sct', 'scf', 'app', 'command', 'sh', 'bash', 'zsh', 'desktop', 'appimage', 'run', 'pkg', 'dmg', 'deb', 'rpm', 'py', 'pyw', 'pl', 'rb']);
export const isProgram = (path: string): boolean => PROGRAMS.has(extensionOf(path));

/** A program by its name, its row or its MZ head, whatever it is called: the card never offers to open one. */
export const isProgramFile = (file: ViewedFile): boolean => isProgram(file.path) || file.row.id === 'program' || file.magic?.format === 'a Windows program';
