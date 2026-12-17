import { flattenTree, type WorkspaceNode } from '@cache/core';

export interface MoveRow {
  key: string;
  kind: 'workspace' | 'folder';
  id: string;
  name: string;
  /** 0 for a workspace, 1 for a folder at its top, then one more per level. */
  depth: number;
  /** Where the item is now: shown, but not a place to go. */
  here: boolean;
  count: number;
}

/** The Move tree as the rows a sheet draws: every workspace with its folders under it (board 54). */
export function moveRows(
  tree: WorkspaceNode[],
  counts: { workspaces: Map<string, number>; folders: Map<string, number> },
): MoveRow[] {
  return flattenTree(tree).map((r) =>
    r.kind === 'workspace'
      ? {
          key: `w:${r.node.workspace.id}`,
          kind: 'workspace',
          id: r.node.workspace.id,
          name: r.node.workspace.name,
          depth: 0,
          here: r.node.here,
          count: counts.workspaces.get(r.node.workspace.id) ?? 0,
        }
      : {
          key: `f:${r.node.folder.id}`,
          kind: 'folder',
          id: r.node.folder.id,
          name: r.node.folder.name,
          depth: r.node.depth,
          here: r.node.here,
          count: counts.folders.get(r.node.folder.id) ?? 0,
        },
  );
}
