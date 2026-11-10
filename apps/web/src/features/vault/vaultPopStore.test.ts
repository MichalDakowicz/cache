import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  closeVaultPop,
  closeVaultPopOf,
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
  it('closing by id is a no-op when another popover is open now', () => {
    openVaultPop(req, { rect });
    const first = vaultPopSnapshot()!.id;
    openVaultPop({ ...req, kind: 'history' }, { rect });
    closeVaultPop(first);
    expect(vaultPopSnapshot()).toMatchObject({ open: true, kind: 'history' });
    closeVaultPop(vaultPopSnapshot()!.id);
    expect(vaultPopSnapshot()?.open).toBe(false);
    closeVaultPop(first + 99);
    expect(vaultPopSnapshot()?.open).toBe(false);
  });
  it('a login that is gone closes only the popover opened for it', () => {
    openVaultPop(req, { rect });
    closeVaultPopOf('other');
    expect(vaultPopSnapshot()?.open).toBe(true);
    closeVaultPopOf('a');
    expect(vaultPopSnapshot()?.open).toBe(false);
  });
  it('locking drops it at once with the callback it held', () => {
    const use = vi.fn();
    openVaultPop({ kind: 'generate', purpose: 'draft', itemId: null, use }, { rect });
    dropVaultPop();
    expect(vaultPopSnapshot()).toBeNull();
    vi.advanceTimersByTime(POP_FADE_MS * 2);
    expect(vaultPopSnapshot()).toBeNull();
  });
  it('hands focus back before it hides, to the given element else the trigger', () => {
    const order: string[] = [];
    const el = (name: string) =>
      ({
        isConnected: true,
        focus: () => order.push(name),
        setAttribute: () => {},
      }) as unknown as HTMLElement;
    const trigger = el('trigger');
    const input = el('input');
    openVaultPop(req, { rect, trigger, returnFocus: () => input });
    closeVaultPop();
    expect(order).toEqual(['input']);
    openVaultPop(req, { rect, trigger });
    closeVaultPop();
    expect(order).toEqual(['input', 'trigger']);
  });
  it('a click elsewhere leaves focus to the click', () => {
    const focus = vi.fn();
    const trigger = { isConnected: true, focus, setAttribute: () => {} } as unknown as HTMLElement;
    openVaultPop(req, { rect, trigger });
    closeVaultPop(undefined, false);
    expect(focus).not.toHaveBeenCalled();
  });
});

describe('focus on close when the trigger still has it', () => {
  it('moves from the trigger to the given element (the password input in an edit)', () => {
    const focus = vi.fn();
    const trigger = {
      isConnected: true,
      focus: vi.fn(),
      setAttribute: () => {},
    } as unknown as HTMLElement;
    const input = { isConnected: true, focus } as unknown as HTMLElement;
    vi.stubGlobal('document', { activeElement: trigger, body: {} });
    openVaultPop(req, { rect, trigger, returnFocus: () => input });
    closeVaultPop();
    vi.unstubAllGlobals();
    expect(focus).toHaveBeenCalled();
    expect(trigger.focus).not.toHaveBeenCalled();
  });
  it('leaves focus that went to some other control alone', () => {
    const focus = vi.fn();
    const trigger = { isConnected: true, focus, setAttribute: () => {} } as unknown as HTMLElement;
    const other = { closest: () => null };
    vi.stubGlobal('document', { activeElement: other, body: {} });
    openVaultPop(req, { rect, trigger });
    closeVaultPop();
    vi.unstubAllGlobals();
    expect(focus).not.toHaveBeenCalled();
  });
});
