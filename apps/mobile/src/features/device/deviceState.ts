import { lastContact, localDeviceId, localPolicy, type DevicePolicy } from '@cache/core';
import { createStore } from '../../lib/store';
import { keyValue } from '../../native/storage';

export interface DeviceState {
  deviceId: string | null;
  policy: DevicePolicy;
  /** The phone has a fingerprint (or other biometric) enrolled; choosing it is possible. */
  biometricAvailable: boolean;
  /** When this phone first signed in, from its own row. */
  createdAt: number | null;
  /** The last time the server answered, for the "synced" line. */
  contactAt: number | null;
}

export const deviceStore = createStore<DeviceState>({
  deviceId: localDeviceId(keyValue),
  policy: localPolicy(keyValue),
  biometricAvailable: false,
  createdAt: null,
  // kept across restarts: an offline start still says when the server last answered
  contactAt: lastContact(keyValue),
});

/** The policy as saved on this phone. */
export const currentPolicy = (): DevicePolicy => localPolicy(keyValue);
