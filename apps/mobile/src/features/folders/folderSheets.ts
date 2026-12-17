import type { DeletePlan } from '@cache/core';
import { createStore } from '../../lib/store';
import { onForget } from '../sync/forgetHooks';
import type { MoveTarget } from '../workspaces/workspaceSheets';

export type FolderDialog =
  /** `parent` null: the top of `workspace`; `move`: the item whose Move list asked; it goes in. */
  | { kind: 'new'; workspace: string; parent: string | null; move?: MoveTarget }
  | { kind: 'rename'; id: string }
  | { kind: 'delete'; id: string; plan: DeletePlan };

interface Sheets {
  /** A long press on a chip: the small menu grows from the finger (board 45). */
  chip: { id: string; at: { x: number; y: number } } | null;
  dialog: FolderDialog | null;
}

const NONE: Sheets = { chip: null, dialog: null };

export const folderSheets = createStore<Sheets>(NONE);

onForget(() => folderSheets.set(NONE));
