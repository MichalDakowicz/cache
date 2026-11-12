import { describe, expect, it } from 'vitest';
import { confirmFailureText } from './confirmText';

describe('confirmFailureText', () => {
  it('uses the lock screen wording for every failure', () => {
    expect(confirmFailureText('wrong-password')).toBe("That password doesn't match this instance.");
    expect(confirmFailureText('rate-limited')).toBe('Too many tries. Wait a minute.');
    expect(confirmFailureText('unreachable')).toBe("Can't reach the server.");
  });
});
