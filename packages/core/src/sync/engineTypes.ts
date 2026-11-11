import type { SyncRemote } from './remote';
import type { LocalStore } from './localStore';
import type { ConflictChoice, SyncConflict, SyncStatus, SyncTable, ViewRow } from './types';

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
  update(table: SyncTable, id: string, patch: Record<string, unknown>): Promise<void>;
  remove(table: SyncTable, id: string): Promise<void>;
  conflicts(): Promise<SyncConflict[]>;
  resolve(table: SyncTable, id: string, choice: ConflictChoice): Promise<void>;
  /** Ops not yet on the server (ready and parked). */
  unsynced(): Promise<number>;
  setOffline(offline: boolean): void;
}
