import * as LocalAuthentication from 'expo-local-authentication';

/** A fingerprint (or other enrolled biometric) the phone can check: hardware and at least one enrolment. */
export async function biometricAvailable(): Promise<boolean> {
  try {
    return (
      (await LocalAuthentication.hasHardwareAsync()) &&
      (await LocalAuthentication.isEnrolledAsync())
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
    });
    return result.success;
  } catch {
    return false;
  }
}
