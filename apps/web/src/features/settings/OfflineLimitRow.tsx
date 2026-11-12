import { useCallback, useState } from 'react';
import { OFFLINE_LIMIT_DAYS, type OfflineLimitDays } from '@cache/core';
import { CLOSE_MS, calm } from '../conflict/motion';
import { usePresence } from '../conflict/usePresence';
import { changePolicy, useDeviceState } from '../lock/deviceStore';
import { ConfirmItsYouSheet } from './ConfirmItsYouSheet';
import { offlineLimitLabel } from './durationText';
import { Row } from './Row';

/** Any change waits for the password: a longer limit loosens what a stolen laptop can do offline. */
export function OfflineLimitRow() {
  const { policy } = useDeviceState();
  const [pending, setPending] = useState<OfflineLimitDays | null>(null);
  const { shown, closing } = usePresence(pending, calm() ? 0 : CLOSE_MS);

  const confirmed = useCallback(async () => {
    if (pending !== null) await changePolicy({ offlineLimitDays: pending });
    setPending(null);
  }, [pending]);

  return (
    <Row
      title="Offline for longer than"
      hint="Secrets ask for the password once this computer hasn't reached your server this long."
    >
      <select
        className="select"
        aria-label="Offline for longer than"
        value={pending ?? policy.offlineLimitDays}
        onChange={(e) => setPending(Number(e.target.value) as OfflineLimitDays)}
      >
        {OFFLINE_LIMIT_DAYS.map((d) => (
          <option key={d} value={d}>
            {offlineLimitLabel(d)}
          </option>
        ))}
      </select>
      {shown !== null && (
        <ConfirmItsYouSheet
          closing={closing}
          onCancel={() => setPending(null)}
          onConfirmed={confirmed}
        />
      )}
    </Row>
  );
}
