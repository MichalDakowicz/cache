/** The tables with text: what conflicts, tags, search and AI work on. */
export type ContentTable = 'notes' | 'docs';
/** Places that hold notes and docs. */
export type PlaceTable = 'workspaces' | 'folders';
/**
 * Everything the engine keeps a copy of and queues edits for. Places and images have no text, so
 * edits are last-writer-wins.
 */
export type SyncTable = ContentTable | PlaceTable | 'images';

export const isContentTable = (table: SyncTable): table is ContentTable =>
  table === 'notes' || table === 'docs';

export const isPlace = (table: SyncTable): table is PlaceTable =>
  table === 'workspaces' || table === 'folders';

/** Raw row as the server returns it (snake_case), including joined tags (note_tags/doc_tags shape). */
export type ServerRow = Record<string, unknown> & { id: string; updated_at: string };

export type OpKind = 'create' | 'update' | 'delete';

export interface QueuedOp {
  /** Assigned by the store, increasing. */
  seq: number;
  table: SyncTable;
  id: string;
  kind: OpKind;
  /** Columns to write, snake_case. A content op has `body` (and derived `title`, plus `kind`/`remind_at` for notes). */
  patch: Record<string, unknown>;
  /** updated_at of the snapshot row this edit was made on; null for create. */
  baseUpdatedAt: string | null;
  /** body of that snapshot row; null for create or a metadata-only op. */
  baseBody: string | null;
  /** Client clock, for display only. */
  at: string;
  /** 'parked-conflict': waiting for the user's choice; 'parked-failed': the server refused it for good. Absent = ready. */
  state?: 'parked-conflict' | 'parked-failed';
  attempts?: number;
  /** A create that was handed to the network: the row may exist on the server, so it must not be cancelled or folded into. */
  sent?: boolean;
  /** The engine (tab) that queued it; only that engine's later saves fold into it. Absent: queued by an older version. */
  origin?: string;
  /** The engine was offline when this edit was typed; the conflict sheet words who was offline by it. */
  madeOffline?: boolean;
}

export interface SyncConflict {
  table: ContentTable;
  id: string;
  mine: string;
  theirs: string;
  base: string | null;
  theirsUpdatedAt: string;
  /** devices.id of the device that wrote `theirs`, or null. */
  editedBy: string | null;
  /** This computer's edit was made while offline (see QueuedOp.madeOffline). */
  mineOffline: boolean;
  at: string;
}

export type ConflictChoice = 'mine' | 'theirs' | 'both';

/**
 * A choice, or the exact text the owner was shown (merged, or assembled from per-change picks).
 * `from` is the text the item held when that was shown: if it holds something else by the time the
 * choice is applied, it was typed on top of the shown text and is kept instead of `body`.
 */
export type ConflictResolution = ConflictChoice | { body: string; from?: string | undefined };

export interface SyncStatus {
  /** Last network attempt failed with a network error (status 0 / TypeError) or the engine was told it is offline. */
  offline: boolean;
  /** Ops in the queue that are not parked. */
  pending: number;
  /** True when ready ops have failed 3+ times in a row while the server was reachable, or any op is parked-failed. */
  failing: boolean;
  /** Ops the server refused for good (parked-failed); not retried until retryFailed(). Also counted by `failing`. */
  refused: number;
  conflicts: number;
  /** ISO, when this device and the server last agreed: a push round or realtime change that left no ready ops. */
  lastSyncedAt: string | null;
  /** True once a full pull of this store has completed; a realtime change or push does not count. */
  pulledOnce: boolean;
}

/**
 * What the screen shows. `base` is the server version the visible text is built on (the earliest
 * queued text edit's base, else the snapshot), the stamp an editor hands back with its next save;
 * null for a row that only exists as a queued create.
 */
export type ViewRow = ServerRow & {
  pending: boolean;
  base: { updatedAt: string; body: string } | null;
  /** The server's text and the device that wrote it, whatever is queued on top; null for a queued create. */
  snapshot: { updatedAt: string; body: string; editedBy: string | null } | null;
};

/** A note or doc, named without its text. */
export interface RowRef {
  table: ContentTable;
  id: string;
}
