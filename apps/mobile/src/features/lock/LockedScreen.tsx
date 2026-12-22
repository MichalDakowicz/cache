import { effectiveIntervalDays, localOpenDays } from '@cache/core';
import type { LockState } from '../../lib/lockDecision';
import { useStore } from '../../lib/store';
import { keyValue } from '../../native/storage';
import { deviceStore } from '../device/deviceState';
import { LockScreen } from './LockScreen';
import { unlockWithBiometric, unlockWithPassword } from './useLock';

/** The lock screen with this phone's own policy: over the app, and in the share window. */
export function LockedScreen({ state }: { state: Extract<LockState, { phase: 'locked' }> }) {
  const { policy, biometricAvailable } = useStore(deviceStore);
  return (
    <LockScreen
      state={state}
      days={effectiveIntervalDays(policy.passwordIntervalDays, localOpenDays(keyValue), Date.now())}
      fingerprint={policy.open === 'biometric' && biometricAvailable}
      onPassword={unlockWithPassword}
      onBiometric={unlockWithBiometric}
    />
  );
}
