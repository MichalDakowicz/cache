import { describe, expect, it } from 'vitest';
import { connectStep, needsUnlock, unlockStep } from './addServerStep';

describe('add server unlock step', () => {
  it('asks to unlock first when a token is typed and secrets are locked', () => {
    expect(connectStep('sk-1', false)).toBe('unlock');
    expect(needsUnlock('sk-1', false)).toBe(true);
  });

  it('connects straight away without a token or with secrets open', () => {
    expect(connectStep('', false)).toBe('connect');
    expect(connectStep('  ', false)).toBe('connect');
    expect(connectStep('sk-1', true)).toBe('connect');
  });

  it('connects once the unlock succeeds and sends nothing while it is open or cancelled', () => {
    expect(unlockStep(true)).toBe('connect');
    expect(unlockStep(false)).toBe('wait');
  });
});
