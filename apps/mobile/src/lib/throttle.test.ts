import { describe, expect, it } from 'vitest';
import { createGate } from './throttle';

describe('createGate', () => {
  it('lets one call through per window', () => {
    const gate = createGate(5000);
    expect(gate(1000)).toBe(true);
    expect(gate(3000)).toBe(false);
    expect(gate(6000)).toBe(true);
  });
});
