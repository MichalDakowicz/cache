import { useEffect, useState } from 'react';
import { listPasswordHistory, type SecretSession } from '@cache/core';
import { toast } from '../../lib/toast';
import { secretsSession } from '../lock/secretsSession';
import { historyRows, type HistoryRow } from './historyRows';

/**
 * The login's old passwords, newest first; null until they have been read. They live in this
 * component's state only, and a read that comes back after the session locked is dropped.
 */
export function usePasswordHistory(
  session: SecretSession,
  itemId: string,
  onFail: () => void,
): HistoryRow[] | null {
  const [rows, setRows] = useState<HistoryRow[] | null>(null);

  useEffect(() => {
    let stale = false;
    listPasswordHistory(session, itemId).then(
      (versions) => {
        if (!stale && secretsSession() === session) setRows(historyRows(versions));
      },
      () => {
        if (stale || secretsSession() !== session) return;
        toast('Could not reach the server');
        onFail();
      },
    );
    return () => {
      stale = true;
    };
    // a failed read closes the popover once; the callback is not a reason to read again
  }, [session, itemId]);

  return rows;
}
