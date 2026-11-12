import { describe, expect, it } from 'vitest';
import { SecretsError } from '@cache/core';
import { canChange, changeFailure, differs, isWeak } from './passwordChangeFlow';

describe('isWeak', () => {
  it('flags short passwords, not long ones or an empty field', () => {
    expect(isWeak('abc123')).toBe(true);
    expect(isWeak('amber-falcon-quartz-lemon-42')).toBe(false);
    expect(isWeak('')).toBe(false);
  });
});

describe('canChange', () => {
  it('needs all fields and matching new passwords', () => {
    expect(canChange('old', 'new', 'new')).toBe(true);
    expect(canChange('old', 'new', 'nex')).toBe(false);
    expect(canChange('', 'new', 'new')).toBe(false);
    expect(canChange('old', '', '')).toBe(false);
    expect(differs('a', 'b')).toBe(true);
  });
});

describe('changeFailure', () => {
  it('maps the core errors to the three outcomes', () => {
    expect(changeFailure(new SecretsError('wrong-password'), true)).toBe('wrong-password');
    expect(changeFailure(new SecretsError('inconsistent'), true)).toBe('broken');
    expect(changeFailure(new SecretsError('request-failed'), true)).toBe('server');
    expect(changeFailure(new Error('network'), true)).toBe('server');
  });
  it('offline is the server message, except a broken vault known from the data', () => {
    expect(changeFailure(new SecretsError('wrong-password'), false)).toBe('server');
    expect(changeFailure(new Error('network'), false)).toBe('server');
    expect(changeFailure(new SecretsError('inconsistent'), false)).toBe('broken');
  });
});
