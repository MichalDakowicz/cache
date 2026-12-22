export { SecretsError, type SecretsErrorCode } from './errors';
export {
  deviceKeyOf,
  importDataKey,
  sessionFromKey,
  sessionFromRawKey,
  type DataKeyTap,
  type SecretSession,
} from './session';
export { refreshSecretsCopy } from './refresh';
export {
  setSecretsCopyProvider,
  type SecretsCopy,
  type SecretRowRecord,
  type StoredKeyWrap,
} from './copy';
export { checkPasswordLocally, confirmPasswordOrLocal, type PasswordCheck } from './localCheck';
export {
  isSecretsSetUp,
  refreshKeyWrap,
  setupSecrets,
  unlockSecrets,
  changePassword,
  type KeyOptions,
} from './keys';
export * from './vault';
export * from './envs';
export { parseDotenv, serializeDotenv, type DotenvLine, type DotenvEntry } from './dotenv';
export { diffEnv, checkAgainstExample, type EnvDiff, type ExampleCheck } from './envCheck';
export {
  generatePassword,
  estimateBits,
  WEAK_BITS,
  strengthLabel,
  strengthFill,
  GENERATOR_LENGTHS,
  type GeneratorMode,
  type StrengthLabel,
  type GeneratorOptions,
  type GeneratedPassword,
} from './generator';
export {
  totpCode,
  totpSecondsLeft,
  isValidTotp,
  type TotpAlgorithm,
  type TotpOptions,
} from './totp';
export { listPasswordHistory, type PasswordVersion } from './history';
export { isSecretKey, isMasked } from './mask';
export * from './import';
export { subscribeSecrets, type SecretsTable } from './subscribe';
