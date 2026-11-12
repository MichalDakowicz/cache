import type { CredentialFailure } from '@cache/core';

const TEXT: Record<CredentialFailure, string> = {
  'wrong-password': "That password doesn't match this instance.",
  'rate-limited': 'Too many tries. Wait a minute.',
  unreachable: "Can't reach the server.",
};

/** What "Confirm it's you" says under the field when the password was not accepted. */
export const confirmFailureText = (failure: CredentialFailure): string => TEXT[failure];
