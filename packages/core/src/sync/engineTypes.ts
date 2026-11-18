import type { RemoteChange } from './applyChange';
import type { SyncRemote } from './remote';
import type { LocalStore } from './localStore';
import type {
  ConflictResolution,
  RowRef,
  SyncConflict,
  SyncStatus,
  SyncTable,
  ViewRow,
} from './types';

export interface EngineDeps {
  store: LocalStore;
  remote: SyncRemote;
  /** Runs fn exclusively across tabs (web: navigator.locks). Default: an in-process mutex. */
  lock?: <T>(fn: () => Promise<T>) => Promise<T>;
  /** Tells other tabs the store changed; `listen` is how they tell us. */
  broadcast?: { post: () => void; listen: (fn: () => void) => () => void };
  now?: () => Date;
  /** Backoff schedule in ms for failed pushes; the last step repeats. */
  backoff?: number[];
}

export interface SyncEngine {
  /** Pulls, then pushes; keeps pushing local writes and retrying with backoff until stop(). */
  start(): void;
  stop(): void;
  /** Push then pull, under the lock, never concurrently with itself. Never rejects. */
  syncNow(): Promise<void>;
  pull(): Promise<void>;
  rows(table: SyncTable): Promise<ViewRow[]>;
  row(table: SyncTable, id: string): Promise<ViewRow | null>;
  status(): SyncStatus;
  /** Called after any change to the view or status (local write, pull, push result, other tab). */
  subscribe(fn: () => void): () => void;
  /** Local writes are durable once their promise resolves; a push follows shortly after. */
  create(table: SyncTable, patch: Record<string, unknown>, id?: string): Promise<ViewRow>;
  /** Many creates in one durable step and one change event; ids are made here. Resolves to how many. */
  createMany(table: SyncTable, patches: Record<string, unknown>[]): Promise<number>;
  /**
   * `opts.base` is the `base` of the row as the editor was last given it. A text edit is based on
   * the newer of that and what this engine's last landed save of the row left, so it never builds
   * on a version older than what the person was looking at (or typing on).
   */
  update(
    table: SyncTable,
    id: string,
    patch: Record<string, unknown>,
    opts?: { base?: { updatedAt: string; body: string } | undefined },
  ): Promise<void>;
  remove(table: SyncTable, id: string): Promise<void>;
  /**
   * An open editor took the server's newer version of the row: saves are judged against it from
   * now on, even if the editor is opened again. Never moves back to an older version.
   */
  adoptBase(table: SyncTable, id: string, base: { updatedAt: string; body: string }): Promise<void>;
  conflicts(): Promise<SyncConflict[]>;
  /** Applies the choice; resolves to the text the editor must show now (null: the row is gone). */
  resolve(table: SyncTable, id: string, choice: ConflictResolution): Promise<string | null>;
  /** Makes every edit the server refused ready again (start() does this once). */
  retryFailed(): Promise<void>;
  /** Gives up on this row's queued edits and conflict; the view falls back to the snapshot. */
  discard(table: SyncTable, id: string): Promise<void>;
  /** One row changed on the server (realtime): reads just that row, never the tables. */
  applyChange(table: SyncTable, change: RemoteChange): Promise<void>;
  /** Ops not yet on the server (ready and parked). */
  unsynced(): Promise<number>;
  /** The notes and docs whose edits the server refused for good (see retryFailed, discard). */
  refusedRows(): Promise<RowRef[]>;
  /** The notes and docs that have an edit not on the server yet. */
  unsyncedRows(): Promise<RowRef[]>;
  setOffline(offline: boolean): void;
}
