import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  closeContextMenu,
  closeOwnedMenu,
  isContextMenuOpen,
  item,
  menuSnapshot,
  openContextMenu,
} from './menuStore';

afterEach(() => {
  closeContextMenu();
  vi.useRealTimers();
});

describe('menu items after close', () => {
  it('stay for the fade-out, then are let go', () => {
    vi.useFakeTimers();
    openContextMenu([item('copy', 'Copy', undefined, () => undefined)], 0, 0, 'login');
    closeContextMenu();
    expect(isContextMenuOpen()).toBe(false);
    expect(menuSnapshot()?.items).toHaveLength(1);
    vi.advanceTimersByTime(250);
    expect(menuSnapshot()?.items).toEqual([]);
  });

  it('a menu opened during the fade-out keeps its items', () => {
    vi.useFakeTimers();
    openContextMenu([item('copy', 'Copy', undefined, () => undefined)], 0, 0);
    closeContextMenu();
    openContextMenu([item('key', 'Key', undefined, () => undefined)], 0, 0);
    vi.advanceTimersByTime(250);
    expect(menuSnapshot()?.items).toHaveLength(1);
  });

  it('closeOwnedMenu closes only its own owner, and lets go at once', () => {
    openContextMenu([item('copy', 'Copy', undefined, () => undefined)], 0, 0, 'note');
    closeOwnedMenu('login');
    expect(isContextMenuOpen()).toBe(true);
    closeOwnedMenu('note');
    expect(isContextMenuOpen()).toBe(false);
    expect(menuSnapshot()?.items).toEqual([]);
  });
});

describe('menu focus', () => {
  it('takes focus unless the opener asks to keep it in the text', () => {
    openContextMenu([], 0, 0);
    expect(menuSnapshot()?.focus).toBe(true);
    openContextMenu([], 0, 0, undefined, false);
    expect(menuSnapshot()?.focus).toBe(false);
  });
});
