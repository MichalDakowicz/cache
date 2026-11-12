import { useSyncExternalStore } from 'react';
import { localDeviceId, localPolicy, type DevicePolicy } from '@cache/core';
import { hasBiometricCredential } from './biometric';

export interface DeviceState {
  deviceId: string | null;
  policy: DevicePolicy;
  /** The authenticator exists and has been enrolled on this device. */
  biometric: boolean;
  /** The authenticator exists here; enrolling is possible. */
  biometricAvailable: boolean;
  /** When this device first signed in, from its own row. */
  createdAt: number | null;
}

let state: DeviceState = {
  deviceId: localDeviceId(localStorage),
  policy: localPolicy(localStorage),
  biometric: hasBiometricCredential(),
  biometricAvailable: false,
  createdAt: null,
};
const listeners = new Set<() => void>();

export const deviceState = (): DeviceState => state;

export function setDeviceState(patch: Partial<DeviceState>): void {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

/** The policy as saved on this device, which other tabs change; memory can be behind it. */
export const currentPolicy = (): DevicePolicy => localPolicy(localStorage);
/** What this tab's screens currently show. */
export const livePolicy = (): DevicePolicy => state.policy;

export function useDeviceState(): DeviceState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
    () => state,
  );
}
