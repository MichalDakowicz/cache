import {
  confirmPasswordOrLocal,
  getClient,
  importDataKey,
  isSecretsSetUp,
  offlineLimitPassed,
  savePasswordAt,
  secretsFlow,
  SecretsError,
  sessionFromKey,
  setupSecrets,
  unlockFailure,
  unlockSecrets,
  type DataKeyTap,
  type Policy,
  type SecretSession,
  type UnlockResult,
} from '@cache/core';
import { nativeArgon2Ok } from '../../boot';
import { isOnline } from '../../native/network';
import { keyValue } from '../../native/storage';
import { sync, syncAfterAuth } from '../device/deviceSession';
import { currentPolicy, deviceStore } from '../device/deviceState';
import { lockState, passwordDue } from '../lock/lockStore';
import { fingerprintKeyKept, forgetKey, loadKeyBytes, saveKey } from './keyKeeper';
import { secretsGeneration, setSecretsSession } from './session';

export const offlineTooLong = (): boolean =>
  offlineLimitPassed(keyValue, Date.now(), currentPolicy().offlineLimitDays);

/** What the locked screen offers: the fingerprint falls back to the password when its key cannot be used. */
export function secretsMethod(): Policy {
  const { policy, biometricAvailable } = deviceStore.get();
  if (policy.secrets !== 'biometric') return policy.secrets;
  const usable = biometricAvailable && !passwordDue() && !offlineTooLong() && fingerprintKeyKept();
  return usable ? 'biometric' : 'password';
}

/** The window length is read at unlock: a new setting applies from the next one. */
function openSecrets(session: SecretSession): void {
  const { secrets, secretsOpenMinutes } = currentPolicy();
  setSecretsSession(session, secrets === 'none' ? 0 : secretsOpenMinutes * 60_000);
}

/** The kept key as a session key; nothing while the password is due. */
async function loadKept(): Promise<CryptoKey | null> {
  if (passwordDue()) return null;
  const bytes = await loadKeyBytes(currentPolicy().secrets);
  if (!bytes) return null;
  try {
    return await importDataKey(bytes);
  } catch {
    await forgetKey();
    return null;
  } finally {
    bytes.fill(0);
  }
}

export const env: secretsFlow.FlowEnv = {
  generation: secretsGeneration,
  policy: () => currentPolicy().secrets,
  phase: () => lockState().phase,
  loadKey: () =>
    secretsFlow.keyWithinLimit({ limitPassed: offlineTooLong, settle: sync, load: loadKept }),
  forgetKey,
  sessionFromKey,
  open: openSecrets,
};

/** Opens from the key on this phone: at once for 'none', behind Android's prompt for a finger. */
export const unlockFromDevice = (): Promise<boolean> =>
  secretsFlow.openFromDevice(env, secretsFlow.begin(env));

const keepFor = (bytes: Uint8Array) => (): Promise<void> =>
  secretsFlow.keepKey({
    live: () => deviceStore.get().policy.secrets,
    saved: () => currentPolicy().secrets,
    save: async () => {
      const generation = secretsGeneration();
      // a Keystore that refuses only means the password is asked again next time
      await saveKey(currentPolicy().secrets, bytes).catch(forgetKey);
      // locked or wiped while it was being written
      if (secretsGeneration() !== generation) await forgetKey();
    },
    forget: forgetKey,
  });

/** Creates the vault the first time, as the web's locked board does, else unwraps it. */
async function sessionFor(password: string, onDataKey: DataKeyTap): Promise<SecretSession> {
  if (!(await isSecretsSetUp())) {
    // a native Argon2id that differs from the reference would wrap the data key with another key
    if (!(await nativeArgon2Ok())) throw new Error('argon2 self-test failed');
    try {
      return await setupSecrets(password, { onDataKey });
    } catch (err) {
      // another device set it up first
      if (!(err instanceof SecretsError && err.code === 'already-setup')) throw err;
    }
  }
  return unlockSecrets(password, { onDataKey });
}

export async function unlockWithPassword(password: string): Promise<UnlockResult> {
  // as the app was when the password was typed: a lock during the checks must not be answered
  const started = secretsFlow.begin(env);
  const { result, local } = await confirmPasswordOrLocal(
    getClient(),
    password,
    keyValue,
    !isOnline(),
  );
  if (result !== 'ok') return result;
  let raw: Uint8Array = new Uint8Array(0);
  try {
    let session: SecretSession;
    try {
      session = await sessionFor(password, (bytes) => (raw = bytes));
    } catch (err) {
      const failure = err instanceof SecretsError ? unlockFailure(err.code) : null;
      if (!failure) throw err;
      return failure;
    }
    savePasswordAt(keyValue, Date.now());
    // checked on this phone alone: waiting for the server would only hold the screen
    if (local) void sync();
    else await syncAfterAuth();
    await secretsFlow.finishUnlock(env, started, session, keepFor(raw));
    return 'ok';
  } finally {
    raw.fill(0);
  }
}
