// Runs once, before any @cache/core call: the native Argon2id and the encrypted key-value store.
import { setKeyValueStore } from '@cache/core';
import { nobleArgon2id, setArgon2id, type Argon2idImpl } from '@cache/crypto';
import { argon2KnownAnswer } from './lib/argon2Check';
import { argon2id } from './native/argon2';
import { clearCameraFrames, clearShareCopies, removeLegacyHttpCache } from './native/cacheDir';
import { keyValue } from './native/storage';
import { applyThemePreference, savedThemePreference } from './theme/preference';

const native: Argon2idImpl = (password, salt, p) =>
  argon2id(password, salt, { memoryKiB: p.m, passes: p.t, parallelism: p.p, dkLen: p.dkLen });

// A self-test with small parameters decides which one derives keys: until it has answered, and if
// the native output differs from the reference, the pure JS one does (slow, but the same bytes).
const nativeOk = argon2KnownAnswer(native);
setArgon2id(async (password, salt, p) =>
  (await nativeOk) ? native(password, salt, p) : nobleArgon2id(password, salt, p),
);

/** Whether this build's native Argon2id matches the reference; Change password needs a yes. */
export const nativeArgon2Ok = (): Promise<boolean> => nativeOk;

setKeyValueStore(keyValue);
applyThemePreference(savedThemePreference());

// frames, shared copies or responses an earlier run left in the cache directory
clearCameraFrames();
clearShareCopies();
removeLegacyHttpCache();
