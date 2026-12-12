export { createSyncEngine } from './engine';
export type { EngineDeps, SyncEngine } from './engineTypes';
export type { RemoteChange } from './applyChange';
export { createMemoryStore } from './memoryStore';
export { openIdbStore, deleteIdbStore } from './idbStore';
export type { LocalStore, QueuePlan } from './localStore';
export type { PieceItem, PieceRecord, PieceStore } from './pieceStore';
export { createSupabaseRemote } from './remote';
export type { SyncRemote } from './remote';
export { isNetworkError } from './status';
export { applyQueue } from './view';
export { compareInstants } from './instant';
export { diffHunks, diffLines } from './diff';
export type { DiffLine } from './diff';
export { merge3, mergeRegions } from './merge3';
export type { Region } from './merge3';
export { coalesce } from './coalesce';
export type { CoalescePlan, NewOp } from './coalesce';
export type {
  ConflictChoice,
  ConflictResolution,
  ContentTable,
  OpKind,
  QueuedOp,
  ServerRow,
  SyncConflict,
  RowRef,
  SyncStatus,
  SyncTable,
  ViewRow,
} from './types';
export { onRowSaved } from './saved';
export { LocalError, isLocalError, local as localWork } from './localError';
export { createLocalWrites } from './localWrites';
export type { Base, LocalWrites } from './localWrites';
export { createHiddenRows } from './hiddenRows';
export type { HiddenRows } from './hiddenRows';
export { createTagEvents } from './tagEvents';
export { watchRefused } from './watchRefused';
