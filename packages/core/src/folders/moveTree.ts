import type { Workspace } from '../workspaces/model';
import type { Folder } from './model';
import { childrenOf, descendantsOf } from './tree';

export interface FolderNode {
  folder: Folder;
  /** 1 for a folder at the top of a workspace. */
  depth: number;
  /** Where the thing being moved is now, or may not go (itself and what is below it). */
  here: boolean;
  children: FolderNode[];
}

export interface WorkspaceNode {
  workspace: Workspace;
  /** The thing being moved is loose in this workspace now. */
  here: boolean;
  folders: FolderNode[];
}

export interface Moving {
  /** The place an item sits in now; a folder's own parent. */
  workspaceId: string | null;
  folderId: string | null;
  /** Moving a folder: it and what is below it are no place to go to. */
  folder?: string;
}

/** The "Move to…" picker: every live workspace with its folders nested, by name. */
export function moveTree(live: Workspace[], folders: Folder[], moving: Moving): WorkspaceNode[] {
  const barred = moving.folder
    ? new Set([moving.folder, ...descendantsOf(moving.folder, folders)])
    : new Set<string>();
  const level = (workspace: string, parent: string | null, depth: number): FolderNode[] =>
    childrenOf(folders, workspace, parent)
      .filter((f) => !barred.has(f.id))
      .map((folder) => ({
        folder,
        depth,
        here: folder.id === moving.folderId,
        children: level(workspace, folder.id, depth + 1),
      }));
  // a folder stays in its workspace: the server takes a new parent only from the same one
  const own = moving.folder ? folders.find((f) => f.id === moving.folder)?.workspaceId : undefined;
  return live
    .filter((w) => own === undefined || w.id === own)
    .map((workspace) => ({
      workspace,
      here: moving.folderId === null && workspace.id === moving.workspaceId,
      folders: level(workspace.id, null, 1),
    }));
}

/** The picker as the rows a sheet draws, top to bottom. */
export function flattenTree(
  tree: WorkspaceNode[],
): (
  | { kind: 'workspace'; node: WorkspaceNode }
  | { kind: 'folder'; node: FolderNode; workspace: Workspace }
)[] {
  const rows: ReturnType<typeof flattenTree> = [];
  const walk = (nodes: FolderNode[], workspace: Workspace) => {
    for (const node of nodes) {
      rows.push({ kind: 'folder', node, workspace });
      walk(node.children, workspace);
    }
  };
  for (const node of tree) {
    rows.push({ kind: 'workspace', node });
    walk(node.folders, node.workspace);
  }
  return rows;
}
