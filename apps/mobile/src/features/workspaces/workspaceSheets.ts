import type { ContentTable } from '@cache/core';
import { createStore } from '../../lib/store';
import { onForget } from '../sync/forgetHooks';

export interface MoveTarget {
  table: ContentTable;
  id: string;
}

export type WorkspaceDialog =
  /** `move`: the note or doc whose Move list asked for it; it goes in and the view stays. */
  | { kind: 'new'; move?: MoveTarget }
  | { kind: 'rename'; id: string }
  | { kind: 'delete'; id: string; count: number };

interface Sheets {
  /** The switcher (board 32). */
  switcher: boolean;
  /** A long press on a switcher row: the popover grows from the finger (board 36). */
  row: { id: string; at: { x: number; y: number } } | null;
  /** The note or doc whose "Move to workspace…" list is open (board 38). */
  move: MoveTarget | null;
  dialog: WorkspaceDialog | null;
}

const NONE: Sheets = { switcher: false, row: null, move: null, dialog: null };

export const workspaceSheets = createStore<Sheets>(NONE);

export const openMoveSheet = (table: ContentTable, id: string): void =>
  workspaceSheets.set({ move: { table, id } });

onForget(() => workspaceSheets.set(NONE));
