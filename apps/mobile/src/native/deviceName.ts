import * as Device from 'expo-device';

/** What this phone is called in Devices until it is renamed: its model, or "Phone". */
export const phoneName = (): string => Device.modelName?.trim() || 'Phone';
