import type {
  ClipboardClearSeconds,
  LockAfterMinutes,
  OfflineLimitDays,
  SecretsOpenMinutes,
} from '@cache/core';

const minutes = (n: number): string =>
  n === 60 ? '1 hour' : n === 1 ? '1 minute' : `${n} minutes`;

export const lockAfterLabel = (m: LockAfterMinutes): string => (m === 0 ? 'Never' : minutes(m));
export const secretsOpenLabel = (m: SecretsOpenMinutes): string => minutes(m);
export const clipboardClearLabel = (s: ClipboardClearSeconds): string =>
  s === 60 ? '1 minute' : `${s} seconds`;

const OFFLINE: Record<OfflineLimitDays, string> = {
  0: 'Never',
  3: '3 days',
  7: 'Week',
  14: '2 weeks',
};
export const offlineLimitLabel = (d: OfflineLimitDays): string => OFFLINE[d];

/** The lock screen's line after an idle lock. */
export const idleLockLine = (m: number): string => `Locked after ${minutes(m)} away.`;

/** The vault board's line about the secrets window. */
export const secretsWindowLine = (m: SecretsOpenMinutes): string =>
  `They lock again after ${minutes(m)}.`;
