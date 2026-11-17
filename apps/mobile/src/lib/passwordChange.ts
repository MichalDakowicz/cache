import { estimateBits, SecretsError, WEAK_BITS, type CredentialFailure } from '@cache/core';

export const WEAK_TEXT = 'This password is weak.';
export const MISMATCH_TEXT = "The passwords don't match.";
export const WRONG_TEXT = "That password doesn't match this instance.";
export const SERVER_TEXT = 'Could not reach the server';
export const BROKEN_TEXT =
  "The vault couldn't be opened with this password. Run scripts/setup-owner.mjs on the server to recover.";

/** Same bar the vault uses; a weak password is allowed, only flagged. */
export const isWeak = (password: string): boolean =>
  password !== '' && estimateBits(password) < WEAK_BITS;

/** Change waits for all three fields and for the two new passwords to match. */
export const canChange = (current: string, next: string, again: string): boolean =>
  current !== '' && next !== '' && next === again;

export type ChangeFailure = 'wrong-password' | 'server' | 'broken';

export function changeFailure(err: unknown, online: boolean): ChangeFailure {
  // a broken vault is known from the data itself, whether or not the network answers
  if (err instanceof SecretsError) {
    if (err.code === 'inconsistent') return 'broken';
    if (online && err.code === 'wrong-password') return 'wrong-password';
  }
  return 'server';
}

const CONFIRM: Record<CredentialFailure, string> = {
  'wrong-password': "That password doesn't match this instance.",
  'rate-limited': 'Too many tries. Wait a minute.',
  unreachable: "Can't reach the server.",
};

/** What a password field says under it when the password was not accepted. */
export const confirmFailureText = (failure: CredentialFailure): string => CONFIRM[failure];
