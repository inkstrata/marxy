// The archive's nodes by id: a folder's path, a file's path, and a second entry of one path its path and index.
import type { ArchiveNode } from '@marxy/core/src/viewer/archive.ts';

export interface ArchiveModel {
  readonly nodes: Map<string, ArchiveNode>;
  readonly parentOf: Map<ArchiveNode, ArchiveNode>;
  readonly byIndex: Map<number, ArchiveNode>;
  idOf(n: ArchiveNode): string;
  /** A path as the page says it: inside the one folder that holds everything. */
  shown(p: string): string;
}

export function archiveModel(tree: ArchiveNode, wrap: ArchiveNode | null): ArchiveModel {
  const ids = new Map<ArchiveNode, string>();
  const nodes = new Map<string, ArchiveNode>();
  const parentOf = new Map<ArchiveNode, ArchiveNode>();
  const byIndex = new Map<number, ArchiveNode>();
  (function index(n: ArchiveNode): void {
    for (const k of n.kids.values()) {
      parentOf.set(k, n);
      const id = nodes.has(k.path) ? `${k.path}#${k.entry?.index ?? ''}` : k.path;
      ids.set(k, id);
      nodes.set(id, k);
      if (k.entry) byIndex.set(k.entry.index, k);
      if (k.dir) index(k);
    }
  })(tree);
  return {
    nodes,
    parentOf,
    byIndex,
    idOf: (n) => ids.get(n) ?? n.path,
    shown: (p) => (wrap && p.startsWith(wrap.path) ? p.slice(wrap.path.length) : p),
  };
}
