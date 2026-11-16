/** expo-local-authentication's `SecurityLevel.BIOMETRIC_STRONG` (Android Class 3), by value. */
const BIOMETRIC_STRONG = 3;

/** Only a strong (Class 3) biometric counts: a face unlock that is Class 2 never opens Cache. */
export const isStrongBiometric = (level: number): boolean => level >= BIOMETRIC_STRONG;
