// Runs once, before any @cache/core call: the native Argon2id and the encrypted key-value store.
import { setKeyValueStore } from '@cache/core';
import { setArgon2id } from '@cache/crypto';
import { argon2id } from './native/argon2';
import { keyValue } from './native/storage';
import { applyThemePreference, savedThemePreference } from './theme/preference';

setArgon2id((password, salt, p) =>
  argon2id(password, salt, { memoryKiB: p.m, passes: p.t, parallelism: p.p, dkLen: p.dkLen }),
);
setKeyValueStore(keyValue);
applyThemePreference(savedThemePreference());
