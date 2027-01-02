// What a running page says and what it is refused, kept for the reader to see (the Side's panel, `run-console-panel.ts`).
// A page that runs has no origin and no reach to the window around it, so it cannot be asked: a small script is put in front of
// its own, which reports what the page logs, the errors it throws, the dialogs it asks for and what its policy refuses, with
// `postMessage` to the frame's parent. The page could say anything in its own console, and so can this one be told anything by
// it; it is the page's own account of itself, and nothing in it is acted on. Pure, but for the store's clock-free state.

export type ConsoleKind = 'log' | 'info' | 'debug' | 'warn' | 'error' | 'asked' | 'refused';

export interface ConsoleEntry {
  readonly kind: ConsoleKind;
  readonly text: string;
}

/** Entries kept for one run: the newest, and how many of the oldest were let go. */
export const KEPT = 300;
/** The longest one entry is kept. */
export const LONGEST = 2000;

const MARK = 'marxy-page-console';
const KINDS: ReadonlySet<string> = new Set<ConsoleKind>(['log', 'info', 'debug', 'warn', 'error', 'asked', 'refused']);

/**
 * The script put in front of the page's own. It changes nothing the page can see but the things a sealed frame does nothing
 * with (`alert`, `confirm`, `prompt`, `window.open`, a download link), which it answers as the frame would, and says so.
 */
const TAP = `(function(){try{
var P=window.parent,M=${JSON.stringify(MARK)};
function say(k,t){try{P.postMessage({m:M,k:k,t:String(t).slice(0,${LONGEST})},'*')}catch(e){}}
function show(v){if(typeof v==='string')return v;if(v instanceof Error)return (v.stack||v.name+': '+v.message);
try{var s=JSON.stringify(v);if(s!==undefined)return s}catch(e){}try{return String(v)}catch(e){return '[unprintable]'}}
['log','info','debug','warn','error'].forEach(function(k){var o=console[k];console[k]=function(){
say(k,Array.prototype.map.call(arguments,show).join(' '));return o&&o.apply(console,arguments)}});
window.addEventListener('error',function(e){if(e.target&&e.target!==window)say('error','could not load '+(e.target.src||e.target.href||e.target.tagName));
else say('error',(e.error?show(e.error):(e.message||'error'))+(e.lineno?' (line '+e.lineno+')':''))},true);
window.addEventListener('unhandledrejection',function(e){say('error','unhandled rejection: '+show(e.reason))});
document.addEventListener('securitypolicyviolation',function(e){say('refused',JSON.stringify([e.blockedURI||'',e.effectiveDirective||e.violatedDirective||'']))});
window.alert=function(m){say('asked','alert:'+show(m===undefined?'':m))};
window.confirm=function(m){say('asked','confirm:'+show(m===undefined?'':m));return false};
window.prompt=function(m){say('asked','prompt:'+show(m===undefined?'':m));return null};
window.open=function(u){say('refused',JSON.stringify([String(u||''),'open']));return null};
document.addEventListener('click',function(e){var a=e.target&&e.target.closest&&e.target.closest('a[download]');
if(a)say('refused',JSON.stringify([a.getAttribute('href')||'','download']))},true);
}catch(e){}})();`;

/** `html` with the tap in front of the page's own scripts: in its head when it has one, else after its doctype, else first. */
export function withConsoleTap(html: string): string {
  const tag = `<script>${TAP}</script>`;
  const head = /<head\b[^>]*>/i.exec(html);
  if (head) return html.slice(0, head.index + head[0].length) + tag + html.slice(head.index + head[0].length);
  const doctype = /^\s*(?:<!--[\s\S]*?-->\s*)*<!doctype[^>]*>/i.exec(html);
  return doctype ? doctype[0] + tag + html.slice(doctype[0].length) : tag + html;
}

const WHY: Readonly<Record<string, string>> = {
  'connect-src': 'a page that runs reaches no network',
  'img-src': 'a page’s pictures come only from its own folder',
  'script-src': 'a page’s scripts come only from its own folder',
  'script-src-elem': 'a page’s scripts come only from its own folder',
  'style-src': 'a page’s styles come only from its own folder',
  'style-src-elem': 'a page’s styles come only from its own folder',
  'font-src': 'a page’s fonts come only from its own folder',
  'media-src': 'a page’s media come only from its own folder',
  'frame-src': 'a page holds no other page',
  'child-src': 'a page holds no other page',
  'worker-src': 'a page starts no worker',
  'form-action': 'a page sends no form',
  'object-src': 'a page holds no plug-in',
};
const OPENS = 'a page that runs opens no window';
const DOWNLOADS = 'a page that runs saves nothing to disk';

/** What a refusal the tap reported says, in the reader’s words: what was asked for, and why it was refused. */
export function refusalWords(blocked: string, directive: string): string {
  const what = blocked === 'inline' ? 'an inline script or style' : blocked === 'eval' ? 'code built from text' : blocked || 'something';
  const why = directive === 'open' ? OPENS : directive === 'download' ? DOWNLOADS : (WHY[directive] ?? `its policy (${directive || 'unknown'}) does not allow it`);
  const verb = directive === 'open' ? 'opening a window at' : directive === 'download' ? 'downloading' : 'loading';
  return `${verb} ${what} · ${why}`;
}

const DIALOGS: Readonly<Record<string, string>> = {
  alert: 'asked to show an alert',
  confirm: 'asked you to confirm',
  prompt: 'asked you a question',
};

/** One report from the frame as an entry, or null for anything that is not one. */
export function entryOf(data: unknown): ConsoleEntry | null {
  if (typeof data !== 'object' || data === null) return null;
  const d = data as { m?: unknown; k?: unknown; t?: unknown };
  if (d.m !== MARK || typeof d.k !== 'string' || !KINDS.has(d.k) || typeof d.t !== 'string') return null;
  const kind = d.k as ConsoleKind;
  const text = d.t.slice(0, LONGEST);
  if (kind === 'asked') {
    const at = text.indexOf(':');
    const dialog = text.slice(0, at);
    const said = text.slice(at + 1);
    const how = dialog === 'alert' ? 'nothing was shown' : dialog === 'confirm' ? 'it was answered no' : 'it was answered with nothing';
    return { kind, text: `${DIALOGS[dialog] ?? 'asked for a dialog'}${said ? `: ${said}` : ''} · ${how}, a page that runs has no dialogs` };
  }
  if (kind === 'refused') {
    try {
      const [blocked, directive] = JSON.parse(text) as unknown[];
      return { kind, text: refusalWords(String(blocked ?? ''), String(directive ?? '')) };
    } catch {
      return null;
    }
  }
  return { kind, text };
}

export interface PageConsole {
  entries(): readonly ConsoleEntry[];
  /** How many of the oldest entries were let go to stay within `KEPT`. */
  dropped(): number;
  /** Takes one report from the frame; what is not one is ignored. */
  take(data: unknown): void;
  /** A new run starts: what the last one said is gone. */
  clear(): void;
  /** Called after each change; gives back what stops it. */
  onChange(fn: () => void): () => void;
}

export function createPageConsole(): PageConsole {
  let list: ConsoleEntry[] = [];
  let cut = 0;
  const heard = new Set<() => void>();
  const tell = (): void => {
    for (const fn of [...heard]) fn();
  };
  return {
    entries: () => list,
    dropped: () => cut,
    take(data) {
      const entry = entryOf(data);
      if (!entry) return;
      list = [...list, entry];
      if (list.length > KEPT) {
        cut += list.length - KEPT;
        list = list.slice(-KEPT);
      }
      tell();
    },
    clear() {
      if (list.length === 0 && cut === 0) return;
      list = [];
      cut = 0;
      tell();
    },
    onChange(fn) {
      heard.add(fn);
      return () => void heard.delete(fn);
    },
  };
}
