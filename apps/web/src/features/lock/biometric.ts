const CREDENTIAL_KEY = 'cache-biometric-credential';

const bytes = (n: number): Uint8Array<ArrayBuffer> => crypto.getRandomValues(new Uint8Array(n));
const toText = (b: ArrayBuffer): string => btoa(String.fromCharCode(...new Uint8Array(b)));
const fromText = (s: string): Uint8Array<ArrayBuffer> =>
  Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

/** The platform authenticator (Windows Hello, Touch ID, fingerprint). Needs a secure origin. */
export async function biometricAvailable(): Promise<boolean> {
  try {
    return (
      window.isSecureContext &&
      typeof PublicKeyCredential !== 'undefined' &&
      (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable())
    );
  } catch {
    return false;
  }
}

export function hasBiometricCredential(): boolean {
  try {
    return localStorage.getItem(CREDENTIAL_KEY) !== null;
  } catch {
    return false;
  }
}

export function forgetBiometricCredential(): void {
  try {
    localStorage.removeItem(CREDENTIAL_KEY);
  } catch {
    /* nothing stored */
  }
}

/**
 * Registers this device's authenticator. The check stays on the device: it proves someone passed
 * the OS prompt, it does not unlock any key.
 */
export async function enrolBiometric(): Promise<boolean> {
  try {
    const credential = (await navigator.credentials.create({
      publicKey: {
        challenge: bytes(32),
        rp: { name: 'Cache' },
        user: { id: bytes(16), name: 'Cache', displayName: 'Cache' },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 },
          { type: 'public-key', alg: -257 },
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
          residentKey: 'discouraged',
        },
        timeout: 60_000,
      },
    })) as PublicKeyCredential | null;
    if (!credential) return false;
    localStorage.setItem(CREDENTIAL_KEY, toText(credential.rawId));
    return true;
  } catch {
    return false;
  }
}

export async function verifyBiometric(): Promise<boolean> {
  try {
    const stored = localStorage.getItem(CREDENTIAL_KEY);
    if (!stored) return false;
    const result = await navigator.credentials.get({
      publicKey: {
        challenge: bytes(32),
        allowCredentials: [{ type: 'public-key', id: fromText(stored), transports: ['internal'] }],
        userVerification: 'required',
        timeout: 60_000,
      },
    });
    return result !== null;
  } catch {
    return false;
  }
}
