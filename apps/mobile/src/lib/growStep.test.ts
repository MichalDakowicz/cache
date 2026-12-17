import { describe, expect, it } from 'vitest';
import { growStep } from './growStep';

describe('growStep', () => {
  it('grows a route once its content is ready', () => {
    expect(growStep(null, 'a', false)).toBe('stay');
    expect(growStep(null, 'a', true)).toBe('grow');
  });
  it('grows again from nothing when another route opens straight from one', () => {
    expect(growStep('a', 'b', false)).toBe('stay');
    expect(growStep('a', 'b', true)).toBe('regrow');
  });
  it('does not replay for the same route (a new doc binding its id)', () => {
    expect(growStep(7, 7, true)).toBe('stay');
  });
  it('closes when nothing is open', () => {
    expect(growStep('a', null, true)).toBe('close');
  });
});
