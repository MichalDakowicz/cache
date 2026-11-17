import { describe, expect, it } from 'vitest';
import { isStrongBiometric } from './biometricLevel';

describe('isStrongBiometric', () => {
  it('accepts Class 3 and refuses weaker or none', () => {
    expect(isStrongBiometric(3)).toBe(true);
    expect(isStrongBiometric(2)).toBe(false);
    expect(isStrongBiometric(1)).toBe(false);
    expect(isStrongBiometric(0)).toBe(false);
  });
});
