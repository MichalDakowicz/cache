import type { SecretRowRecord, SecretTable, SecretsCopy } from '../secrets/copy';
import type { NewOp } from './coalesce';
import type { PieceStore } from './pieceStore';
import type { QueuedOp, ServerRow, SyncConflict, SyncTable } from './types';

/** What a `mutateQueue` step does to the queue it was given. */
export interface QueuePlan {
  remove?: number[];
  put?: QueuedOp[];
  append?: NewOp[];
  /** Written in the same transaction, so a conflict and the op that parks it never disagree. */
  putConflict?: SyncConflict;
  removeConflict?: { table: SyncTable; id: string };
}

/**
 * The device's copy: the last rows read from the server (the snapshot) and the queue of local
 * operations not yet sent. Notes and docs are stored as they are; vault and env rows only as the
 * ciphertext the server holds, with the wrapped key. Vault and env plaintext must never reach
 * this store.
 */
export interface LocalStore extends SecretsCopy, PieceStore {
  getRows(table: SyncTable): Promise<ServerRow[]>;
  getRow(table: SyncTable, id: string): Promise<ServerRow | null>;
  putRows(table: SyncTable, rows: ServerRow[]): Promise<void>;
  deleteRows(table: SyncTable, ids: string[]): Promise<void>;
  /** Atomically swaps the whole snapshot of a table. */
  replaceRows(table: SyncTable, rows: ServerRow[]): Promise<void>;
  /**
   * Adds an op, folding it into the queue (see coalesce). Returns the stored op; for a delete that
   * cancelled a pending create nothing is stored and the op comes back with seq 0.
   */
  enqueue(op: NewOp, opts?: { busySeq?: number | undefined }): Promise<QueuedOp>;
  /**
   * One atomic step over the queue: `plan` sees the queue as it is at that moment and says which
   * ops to drop, which to overwrite (same seq) and which to append (never folded) behind the rest.
   * Typing saved meanwhile is either in the queue `plan` reads or lands after the step, never
   * between a read and a write. The conflict change in the plan lands in the same transaction.
   * Returns the appended ops as stored.
   */
  mutateQueue(plan: (queue: QueuedOp[]) => QueuePlan): Promise<QueuedOp[]>;
  /** In seq order. */
  getQueue(): Promise<QueuedOp[]>;
  updateOp(op: QueuedOp): Promise<void>;
  removeOp(seq: number): Promise<void>;
  getConflicts(): Promise<SyncConflict[]>;
  putConflict(conflict: SyncConflict): Promise<void>;
  removeConflict(table: SyncTable, id: string): Promise<void>;
  getMeta<T>(key: string): Promise<T | undefined>;
  setMeta(key: string, value: unknown): Promise<void>;
  deleteMeta(key: string): Promise<void>;
  /** Every meta key that starts with the prefix. */
  metaKeys(prefix: string): Promise<string[]>;
  getSecretRows(table: SecretTable): Promise<SecretRowRecord[]>;
  /** Adds or replaces rows and drops others of the same table, in one step. */
  writeSecretRows(table: SecretTable, put: SecretRowRecord[], removeIds: string[]): Promise<void>;
  /** Clears everything: rows, queue, conflicts, meta, secret rows, the wrapped key and the vectors. */
  wipe(): Promise<void>;
  close?(): void;
}
