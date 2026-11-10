import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  closeVaultPop,
  dropVaultPop,
  openVaultPop,
  POP_FADE_MS,
  toggleVaultPop,
  vaultPopSnapshot,
} from './vaultPopStore';

const rect = { left: 1, top: 2, right: 3, bottom: 4 };
const req = { kind: 'generate', purpose: 'save', itemId: 'a' } as const;

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  dropVaultPop();
  vi.useRealTimers();
});

describe('the vault popover store', () => {
  it('opens with ids only and closes in two steps', () => {
    openVaultPop(req, { rect });
    expect(vaultPopSnapshot()).toMatchObject({ open: true, itemId: 'a', kind: 'generate' });
    closeVaultPop();
    expect(vaultPopSnapshot()?.open).toBe(false);
    vi.advanceTimersByTime(POP_FADE_MS);
    expect(vaultPopSnapshot()).toBeNull();
  });
  it('drops at once on lock', () => {
    openVaultPop(req, { rect });
    dropVaultPop();
    expect(vaultPopSnapshot()).toBeNull();
  });
  it('a new open replaces the old one and cancels its wipe', () => {
    openVaultPop(req, { rect });
    closeVaultPop();
    openVaultPop({ ...req, kind: 'history' }, { rect });
    vi.advanceTimersByTime(POP_FADE_MS * 2);
    expect(vaultPopSnapshot()).toMatchObject({ open: true, kind: 'history' });
  });
  it('the same trigger toggles and carries aria-expanded', () => {
    const attrs: Record<string, string> = {};
    const trigger = {
      getBoundingClientRect: () => rect,
      setAttribute: (k: string, v: string) => void (attrs[k] = v),
    } as unknown as HTMLElement;
    toggleVaultPop(req, trigger);
    expect(vaultPopSnapshot()?.open).toBe(true);
    expect(attrs['aria-expanded']).toBe('true');
    toggleVaultPop(req, trigger);
    expect(vaultPopSnapshot()?.open).toBe(false);
    expect(attrs['aria-expanded']).toBe('false');
  });
});
