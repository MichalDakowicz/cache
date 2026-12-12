import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { rememberScope, rememberWorkspace, storedScope, storedWorkspace } from './workspaceMemory';

const store = new Map<string, string>();
const stub = (setItem?: () => void) =>
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: setItem ?? ((k: string, v: string) => void store.set(k, v)),
  });

beforeEach(() => {
  store.clear();
  stub();
});
afterEach(() => vi.unstubAllGlobals());

describe('the remembered workspace', () => {
  it('is written to this device and read back', () => {
    rememberWorkspace('matro');
    expect(store.get('cache-workspace')).toBe('matro');
    expect(storedWorkspace()).toBe('matro');
  });
  it('is what another start reads from storage', () => {
    store.set('cache-workspace', 'home');
    expect(storedWorkspace()).toBe('home');
  });
  it('still holds for the session when storage refuses the write', () => {
    stub(() => {
      throw new Error('full');
    });
    rememberWorkspace('lab');
    store.clear();
    expect(storedWorkspace()).toBe('lab');
  });
  it('holds when storage cannot even be read', () => {
    rememberWorkspace('lab');
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('blocked');
      },
    });
    expect(storedWorkspace()).toBe('lab');
  });
});

describe('the remembered search scope', () => {
  it('is this workspace until one is chosen', () => {
    expect(storedScope()).toBe('this');
  });
  it('is written to this device and read back', () => {
    rememberScope('all');
    expect(store.get('cache-search-scope')).toBe('all');
    expect(storedScope()).toBe('all');
  });
  it('still holds for the session when storage refuses the write', () => {
    stub(() => {
      throw new Error('full');
    });
    rememberScope('all');
    store.clear();
    expect(storedScope()).toBe('all');
  });
});
