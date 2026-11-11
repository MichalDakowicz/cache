import { useMemo } from 'react';
import { dismiss } from './conflictState';
import { keepBoth, keepSide } from './conflictActions';
import { ConflictSheet } from './ConflictSheet';
import { CLOSE_MS, calm } from './motion';
import { conflictKey } from './queuePolicy';
import { sheetModel } from './sheetModel';
import { useConflictQueue } from './useConflictQueue';
import { useConflicts } from './useConflicts';
import { useOtherDevice } from './useOtherDevice';
import { usePresence } from './usePresence';
import { useShownRow } from './useShownRow';

/** Opens the conflict sheet over whatever is on screen when the engine parks a conflict. */
export function ConflictHost() {
  const next = useConflictQueue(useConflicts());
  const { shown: conflict, closing } = usePresence(next, calm() ? 0 : CLOSE_MS);
  const row = useShownRow(conflict);
  const other = useOtherDevice(conflict?.editedBy ?? null);
  const model = useMemo(
    () => (conflict ? sheetModel(conflict, row, other) : null),
    [conflict, row, other],
  );
  if (!conflict || !model) return null;

  return (
    <ConflictSheet
      key={conflictKey(conflict)}
      model={model}
      closing={closing}
      onKeepMine={() => void keepSide(conflict, 'mine', other)}
      onKeepOther={() => void keepSide(conflict, 'theirs', other)}
      onKeepBoth={() => void keepBoth(conflict)}
      onDismiss={() => dismiss(conflictKey(conflict))}
    />
  );
}
