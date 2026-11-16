import * as LocalAuthentication from 'expo-local-authentication';
import { isStrongBiometric } from '../lib/biometricLevel';

/** A strong (Class 3) biometric the phone can check: hardware and an enrolment at that level. */
export async function biometricAvailable(): Promise<boolean> {
  try {
    return (
      (await LocalAuthentication.hasHardwareAsync()) &&
      isStrongBiometric(await LocalAuthentication.getEnrolledLevelAsync())
    );
  } catch {
    return false;
  }
}

/** Android's own prompt: the check proves someone passed it, it does not unlock any key. */
export async function verifyBiometric(): Promise<boolean> {
  try {
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: 'Unlock Cache',
      cancelLabel: 'Use password',
      disableDeviceFallback: true,
      biometricsSecurityLevel: 'strong',
    });
    return result.success;
  } catch {
    return false;
  }
}
