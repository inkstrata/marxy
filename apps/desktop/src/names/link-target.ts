// Where a relative link in a document leads: one rule for a Markdown page and for every page of the app's own that
// follows links (a Word document's), so none of them can be talked into reaching further than another. A link names a
// file under the document's folder or repository; never another machine (`//host/share`, `\\host\share`, however it is
// encoded), a drive, a scheme or a NUL. A share would be reached the moment its name is looked up, and Windows offers the
// reader's credentials to it, so such a name is refused before anything is read.
import { collapsePath, isInsideImageRoot, normalizePath, opensWithScheme } from '@marxy/core';
import { isUntitled } from '../document/untitled.ts';
import { pathsForDocument } from '../render/images.ts';

export const LINK_ELSEWHERE = 'That link names another machine, a drive or a scheme · nothing was opened.';
export const LINK_DEVICE = 'That link names a device of Windows, not a file · nothing was opened.';
export const LINK_MALFORMED = 'That link is not a well-formed address · nothing was opened.';

/** Whether a link's address opens with a scheme (`mailto:`, `javascript:`), as core tells one: not a drive (`C:/a.md`), and not a file's name with a line. */
export const hasScheme = (href: string): boolean => opensWithScheme(href) && !/^[a-z]:[\\/]/i.test(href);

/** Why `pathPart`, decoded, may not be followed: another machine, a drive, a scheme or a NUL; null when it may. */
function elsewhere(pathPart: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(pathPart);
  } catch {
    return LINK_MALFORMED;
  }
  const slashed = decoded.replace(/\\/g, '/');
  if (slashed.includes('\0') || slashed.startsWith('//') || /^[a-z][a-z0-9+.-]*:/i.test(slashed)) return LINK_ELSEWHERE;
  return null;
}

/** A name Windows keeps for a device in every folder (`NUL`, `con.txt`, `COM1 .log`): opening one reaches the port or the console. */
export const DEVICE = /^(?:con|prn|aux|nul|conin\$|conout\$|(?:com|lpt)[0-9\u00b9\u00b2\u00b3]) *(?:\.|$)/i;

/**
 * Where an address written from the repository's top (`/docs/plan.md`) leads, read as an image's is: from that top, with
 * every refusal a link has. Null for one that is not written so.
 */
export function fromTheTop(path: string, href: string, imageRoot: string): LinkTarget | null {
  if (!/^\/(?!\/)/.test(href) || isUntitled(path)) return null;
  const top = normalizePath(imageRoot).replace(/\/$/, '');
  return localLinkTarget(`${top}/.`, `.${href}`, imageRoot);
}

/** A drive letter is one drive whatever its case: `c:/r` and `C:/r` name one folder. */
const sameDrive = (p: string): string => p.replace(/^([a-z]):/, (_, d: string) => `${d.toUpperCase()}:`);

/** A folder's path as the path of an address: what an address would read as an escape, a query, a fragment, a drive or a separator is escaped, so it reads as itself. */
const asAddress = (path: string): string => path.replace(/[\x00-\x20%#?\\:|]/g, encodeURIComponent);

/** Where a link leads, or why it is refused; `outside` when that is only for leading out of the folder or repository. */
export type LinkTarget = { readonly target: string; readonly fragment: string | undefined } | { readonly refused: string; readonly outside?: true };

/**
 * Where a relative link from the document at `path` leads, as a path on disk (decoded), or the notice that says why it
 * does not open. The target may be any file or folder: what is there, and whether a link on the disk takes it elsewhere,
 * is `lookAt`'s to say (names/there.ts).
 * `imageRoot` is the app's answer for `path` (`AppHandle.imageRoot`): the repository root when the
 * document is in one, else its folder.
 */
export function localLinkTarget(
  path: string,
  href: string,
  imageRoot: string,
): LinkTarget {
  // A scratch document has no folder for a relative link to be relative to: refused, nothing read.
  if (isUntitled(path)) return { refused: 'That link points outside this folder and was not opened.' };
  const hash = href.indexOf('#');
  const pathPart = hash === -1 ? href : href.slice(0, hash);
  const fragment = hash === -1 ? undefined : href.slice(hash + 1);
  const why = elsewhere(pathPart);
  if (why) return { refused: why };
  const { documentDir } = pathsForDocument(path);
  const base = documentDir.endsWith('/') ? documentDir : `${documentDir}/`;
  // A drive path (`C:/r/docs`, as the shell hands paths over) is a file URL's path with a slash before it, and comes
  // back out without one. A share's path (`//server/share`) is a file URL's path as it is.
  const drive = /^[A-Za-z]:\//.test(base);
  const share = base.startsWith('//');
  let url: URL;
  let decoded: string;
  // The path as the link spells it, without its query (`b.md?at=12:30`) and the breaks and tabs an address may hold.
  let written: string;
  try {
    // A space before a scheme (` http:`) is no path, and no address either.
    url = new URL(pathPart, drive ? `file:///${base.slice(0, 2)}${asAddress(base.slice(2))}` : `file://${asAddress(base)}`);
    // The file's own name, decoded once (`my%20notes.md` is `my notes.md`), its `.` and `..` worked out.
    decoded = decodeURIComponent(url.pathname);
    written = decodeURIComponent(pathPart.split('?', 1)[0]!.replace(/[\t\n\r]/g, ''));
  } catch {
    return { refused: LINK_MALFORMED };
  }
  if (url.host !== '') return { refused: LINK_ELSEWHERE };
  if (drive) decoded = decoded.replace(/^\/(?=[A-Za-z]:)/, '');
  if (decoded.includes('\0')) return { refused: LINK_ELSEWHERE };
  // On Windows a backslash is a separator: one decoded from `%5C` would climb where the checks below saw a name. A
  // POSIX name may hold one.
  if ((drive || share) && decoded.includes('\\')) return { refused: LINK_ELSEWHERE };
  // A colon in a link names another drive (`a/D:/x`) or a file's hidden stream (`x:y.md`), and an address reads `D|/x` as
  // the drive too. The folder's own name may hold one, where names may.
  if (written.includes(':') || /^\s*[/\\]*[A-Za-z]\|(?:[/\\]|$)/.test(written)) return { refused: LINK_ELSEWHERE };
  const target = collapsePath(normalizePath(decoded));
  if (target === null) return { refused: 'That link points outside this folder and was not opened.' };
  // `../..//host/x` resolves to a path that opens with two slashes: a share's name, unless the document is on a share.
  if (!share && /^(?:[A-Za-z]:)?\/\//.test(target)) return { refused: LINK_ELSEWHERE };
  if (!isInsideImageRoot(sameDrive(target), sameDrive(imageRoot))) {
    const where = normalizePath(imageRoot) === normalizePath(documentDir) ? 'folder' : 'repository';
    return { refused: `That link points outside this ${where} and was not opened.`, outside: true };
  }
  if ((drive || share) && target.split('/').some((name) => DEVICE.test(name))) return { refused: LINK_DEVICE };
  return { target, fragment };
}
