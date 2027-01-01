// The preview's parts spliced under its entry's unit, as a fenced part of a Markdown page is gone into: `l` on the entry
// goes in, `h` comes out, and an inner part's address is the entry's with its own after it.
import type { ArchiveNode } from '@marxy/core/src/viewer/archive.ts';
import type { ArchiveEntry } from '@marxy/shell-api';
import { unitAt } from '../line/go.ts';
import type { PartUnit } from './types.ts';

type Mutable<T> = { -readonly [K in keyof T]: T[K] };

/** What the preview shows now, for the parts spliced from it. */
export interface InnerSource {
  /** The shown entry's parts, with the node of its entry; null with no preview shown. */
  shown(): { readonly node: ArchiveNode | undefined; readonly parts: () => readonly PartUnit[] } | null;
  idOf(n: ArchiveNode): string;
  open(e: ArchiveEntry): Promise<void>;
}

export interface InnerParts {
  /** The preview's parts as `owner`'s children (null: the top level, a lone gzip's one file). */
  spliced(owner: PartUnit | null, ownerId: string): readonly PartUnit[];
  /** The innermost of the preview's parts that holds line `line` of `owner`'s file; null when none does. */
  onLine(owner: PartUnit | null, ownerId: string, line: number): PartUnit | null;
  /** The entry's unit an inner part is held by, or the unit itself. */
  entryUnitOf(u: PartUnit): PartUnit | null;
  markInner(head: PartUnit | null, run: readonly PartUnit[]): void;
  has(id: string): boolean;
  get(id: string): PartUnit | undefined;
  up(id: string): PartUnit | null;
  /** The id of the inner part the cursor is on, if it is on one. */
  innerId(): string | null;
  /** The parts are made again from the preview that comes. */
  forget(): void;
  /** Runs `fn` with `spliced` giving nothing (the units of the entries are being made). */
  building<T>(fn: () => T): T;
}

export function createInnerParts(src: InnerSource): InnerParts {
  const inner = new Map<string, PartUnit>();
  const innerUp = new Map<string, PartUnit | null>();
  let spliceFor: { readonly entry: string; readonly top: readonly PartUnit[] } | null = null;
  let building = false;
  let innerId: string | null = null;
  let innerPainted: Element[] = [];

  function spliced(owner: PartUnit | null, ownerId: string): readonly PartUnit[] {
    const now = src.shown();
    if (building || !now) return [];
    const n = now.node;
    if (!n || src.idOf(n) !== ownerId) return [];
    if (spliceFor?.entry === ownerId) return spliceFor.top;
    inner.clear();
    innerUp.clear();
    const entry = n.entry!;
    const prefix = `!/${n.path}`;
    const wrap = (u: PartUnit, up: PartUnit | null): PartUnit => {
      const w: Mutable<PartUnit> = {
        id: `${ownerId}>${u.id}`,
        label: u.label,
        address: `${prefix}${u.address}`,
        el: () => u.el(),
        stored: () => u.stored(),
        open: () => src.open(entry),
      };
      inner.set(w.id, w);
      innerUp.set(w.id, up);
      const kids = (u.children ?? []).map((c) => wrap(c, w));
      if (kids.length > 0) w.children = kids;
      return w;
    };
    spliceFor = { entry: ownerId, top: now.parts().map((u) => wrap(u, owner)) };
    return spliceFor.top;
  }

  function onLine(owner: PartUnit | null, ownerId: string, line: number): PartUnit | null {
    if (spliced(owner, ownerId).length === 0) return null;
    // Looked for in the entry's own parts: their addresses are their lines, before the entry's path is put in front.
    const own = unitAt({ top: () => src.shown()?.parts() ?? [] }, null, line);
    return own === null ? null : (inner.get(`${ownerId}>${own.id}`) ?? null);
  }

  function entryUnitOf(u: PartUnit): PartUnit | null {
    let at: PartUnit | null = u;
    while (at && inner.has(at.id)) at = innerUp.get(at.id) ?? null;
    return at;
  }

  function markInner(head: PartUnit | null, run: readonly PartUnit[]): void {
    for (const e of innerPainted) e.classList.remove('marxy-cursor', 'marxy-selected');
    innerPainted = [];
    innerId = head && inner.has(head.id) ? head.id : null;
    for (const u of run) {
      if (!inner.has(u.id)) continue;
      const e = u.el();
      if (!e) continue;
      e.classList.add('marxy-selected');
      if (u.id === head?.id) e.classList.add('marxy-cursor');
      innerPainted.push(e);
    }
  }

  return {
    spliced,
    onLine,
    entryUnitOf,
    markInner,
    has: (id) => inner.has(id),
    get: (id) => inner.get(id),
    up: (id) => innerUp.get(id) ?? null,
    innerId: () => innerId,
    forget() {
      spliceFor = null;
    },
    building(fn) {
      building = true;
      try {
        return fn();
      } finally {
        building = false;
      }
    },
  };
}
