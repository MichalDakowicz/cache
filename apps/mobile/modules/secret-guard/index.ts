import { requireNativeModule } from 'expo';

/**
 * The data key behind the fingerprint: sealed to a Keystore key that needs a strong biometric for
 * every use and dies when a new one is enrolled.
 */
interface BiometricKey {
  /** A key is kept and still works. Never prompts. */
  has(): boolean;
  /** Seals the bytes; no prompt. False when this phone cannot. */
  save(bytes: Uint8Array): Promise<boolean>;
  clear(): void;
  /** Android's prompt; null when it was cancelled or refused, or nothing usable is kept. */
  load(title: string, cancel: string): Promise<Uint8Array | null>;
}

/** A secret on the clipboard, hidden from Android's preview and taken off again on time. */
interface SecretClip {
  copy(text: string, clearAfterMs: number): Promise<boolean>;
  /** Clears a secret that is still waiting to be cleared. */
  clearNow(): Promise<void>;
}

/** Android only. */
export const biometricKey: BiometricKey = requireNativeModule('BiometricKey');
export const secretClip: SecretClip = requireNativeModule('SecretClip');
