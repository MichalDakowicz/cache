import type { ReactNode } from 'react';
import { effectiveIntervalDays, localOpenDays } from '@cache/core';
import { LockScreen } from './LockScreen';
import { useDeviceState } from './deviceStore';
import { useLock } from './useLock';

/** Keeps the app mounted (so nothing being written is lost) but out of reach while locked. */
export function LockGate({ children }: { children: ReactNode }) {
  const { state, unlockWithPassword, unlockWithBiometric } = useLock();
  const { policy, biometric } = useDeviceState();
  const locked = state.phase !== 'open';

  return (
    <>
      <div style={{ display: 'contents' }} {...(locked ? { inert: '' } : {})}>
        {children}
      </div>
      {state.phase === 'locked' && (
        <LockScreen
          state={state}
          days={effectiveIntervalDays(
            policy.passwordIntervalDays,
            localOpenDays(localStorage),
            Date.now(),
          )}
          biometric={policy.open === 'biometric' && biometric}
          onPassword={unlockWithPassword}
          onBiometric={unlockWithBiometric}
        />
      )}
      {state.phase === 'checking' && <div className="lock-gate" aria-hidden="true" />}
    </>
  );
}
