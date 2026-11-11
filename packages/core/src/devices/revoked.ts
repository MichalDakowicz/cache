export interface DeviceChange {
  type: 'insert' | 'update' | 'delete';
  id: string;
  /** The row now says the device was signed out. */
  revoked: boolean;
}

/** True when this change signs out the device with the given id. */
export const revokesDevice = (change: DeviceChange, deviceId: string | null): boolean =>
  deviceId !== null && change.id === deviceId && change.revoked;
