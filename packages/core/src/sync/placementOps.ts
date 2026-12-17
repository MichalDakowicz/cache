import type { QueuedOp } from './types';

export const writesPlacement = (patch: Record<string, unknown>): boolean =>
  'folder_id' in patch || 'workspace_id' in patch || 'trashed_at' in patch;

export const changesHierarchy = ({ table, kind, patch }: Omit<QueuedOp, 'seq'>): boolean =>
  (table === 'folders' && (kind !== 'update' || 'parent_id' in patch || 'deleted_at' in patch)) ||
  (table === 'workspaces' && (kind !== 'update' || 'deleted_at' in patch));
