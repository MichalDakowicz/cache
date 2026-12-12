import { createStore } from '../../lib/store';
import { onForget } from '../sync/forgetHooks';

export type WorkspaceDialog =
  /** `moveId`: the note whose Move list asked for it; it goes in and the view stays. */
  | { kind: 'new'; moveId?: string }
  | { kind: 'rename'; id: string }
  | { kind: 'delete'; id: string; count: number };

interface Sheets {
  /** The switcher (board 32). */
  switcher: boolean;
  /** A long press on a switcher row: the popover grows from the finger (board 36). */
  row: { id: string; at: { x: number; y: number } } | null;
  /** The note whose "Move to workspace…" list is open (board 38). */
  move: string | null;
  dialog: WorkspaceDialog | null;
}

const NONE: Sheets = { switcher: false, row: null, move: null, dialog: null };

export const workspaceSheets = createStore<Sheets>(NONE);

onForget(() => workspaceSheets.set(NONE));
