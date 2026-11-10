export type SecretsErrorCode =
  | 'not-setup'
  | 'already-setup'
  | 'wrong-password'
  | 'locked'
  | 'corrupt'
  | 'request-failed'
  | 'not-found'
  | 'inconsistent'
  | 'invalid-totp'
  | 'empty-import'
  | 'unreadable-import';

/** Messages are fixed strings: they never carry plaintext, keys or row contents. */
export class SecretsError extends Error {
  constructor(readonly code: SecretsErrorCode) {
    super(`secrets: ${code}`);
    this.name = 'SecretsError';
  }
}

export function check<T>(r: { data: T; error: { message: string; code?: string } | null }): T {
  if (r.error) throw new SecretsError('request-failed');
  return r.data;
}
