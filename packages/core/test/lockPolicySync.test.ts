import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_POLICY, type DevicePolicy } from '../src';
import { adoptSavedPolicy } from '../src/lock/policySync';

const policy = (over: Partial<DevicePolicy> = {}): DevicePolicy => ({
  ...DEFAULT_POLICY,
  open: 'none',
  secrets: 'none',
  passwordIntervalDays: 14,
  ...over,
});

describe('adoptSavedPolicy', () => {
  it('does nothing when the saved policy is what this tab has', () => {
    const lock = vi.fn();
    expect(adoptSavedPolicy(policy(), policy(), lock)).toBeNull();
    expect(lock).not.toHaveBeenCalled();
  });

  it('adopts a new secrets policy and locks here', () => {
    const lock = vi.fn();
    const saved = policy({ secrets: 'biometric' });
    expect(adoptSavedPolicy(policy(), saved, lock)).toEqual(saved);
    expect(lock).toHaveBeenCalledOnce();
  });

  it('adopts other changes without locking', () => {
    const lock = vi.fn();
    const saved = policy({ passwordIntervalDays: 3 });
    expect(adoptSavedPolicy(policy(), saved, lock)).toEqual(saved);
    expect(lock).not.toHaveBeenCalled();
  });

  it('adopts a changed duration, such as the offline limit, without locking', () => {
    const lock = vi.fn();
    const saved = policy({ offlineLimitDays: 0 });
    expect(adoptSavedPolicy(policy(), saved, lock)).toEqual(saved);
    expect(lock).not.toHaveBeenCalled();
  });
});
