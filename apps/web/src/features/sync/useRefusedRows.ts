import { useMemo } from 'react';
import { refusedKeys } from '@cache/core';
import { useSyncStatus } from './useSyncStatus';

/** The rows whose edits the server refused, for views and menus that mark or clear them. */
export function useRefusedRows(): ReadonlySet<string> {
  const { refused } = useSyncStatus();
  return useMemo(() => refusedKeys(refused), [refused]);
}
