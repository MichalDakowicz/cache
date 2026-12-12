import { describe, expect, it, vi } from 'vitest';
import { createWorkspaceMemory } from '../src/workspaces';

const make = (setItem?: () => void) => {
  const store = new Map<string, string>();
  const memory = createWorkspaceMemory(() => ({
    getItem: (k) => store.get(k) ?? null,
    setItem: setItem ?? ((k, v) => void store.set(k, v)),
    removeItem: (k) => void store.delete(k),
  }));
  return { store, memory };
};
const full = () => {
  throw new Error('full');
};

describe('the remembered workspace', () => {
  it('is written to this device and read back', () => {
    const { store, memory } = make();
    memory.remember('matro');
    expect(store.get('cache-workspace')).toBe('matro');
    expect(memory.workspace()).toBe('matro');
  });
  it('is what another start reads from storage', () => {
    const { store, memory } = make();
    store.set('cache-workspace', 'home');
    expect(memory.workspace()).toBe('home');
  });
  it('still holds for the session when storage refuses the write', () => {
    const { store, memory } = make(full);
    memory.remember('lab');
    store.clear();
    expect(memory.workspace()).toBe('lab');
  });
  it('holds when storage cannot even be read', () => {
    const memory = createWorkspaceMemory(() => ({
      getItem: full,
      setItem: full,
      removeItem: full,
    }));
    memory.remember('lab');
    expect(memory.workspace()).toBe('lab');
  });
});

describe('the remembered search scope', () => {
  it('is this workspace until one is chosen', () => {
    expect(make().memory.scope()).toBe('this');
  });
  it('is written to this device and read back', () => {
    const { store, memory } = make();
    memory.rememberScope('all');
    expect(store.get('cache-search-scope')).toBe('all');
    expect(memory.scope()).toBe('all');
  });
  it('still holds for the session when storage refuses the write', () => {
    const { store, memory } = make(full);
    memory.rememberScope('all');
    store.clear();
    expect(memory.scope()).toBe('all');
  });
});

describe('subscribe', () => {
  it('tells listeners about each choice until they let go', () => {
    const { memory } = make();
    const listener = vi.fn();
    const stop = memory.subscribe(listener);
    memory.remember('a');
    memory.rememberScope('all');
    expect(listener).toHaveBeenCalledTimes(2);
    stop();
    memory.remember('b');
    expect(listener).toHaveBeenCalledTimes(2);
  });
});

describe('reset', () => {
  it('removes both keys from storage, clears the in-memory copy, and tells listeners', () => {
    const { store, memory } = make();
    const listener = vi.fn();
    memory.subscribe(listener);
    memory.remember('matro');
    memory.rememberScope('all');
    listener.mockClear();

    memory.reset();
    expect(store.has('cache-workspace')).toBe(false);
    expect(store.has('cache-search-scope')).toBe(false);
    expect(memory.workspace()).toBeNull();
    expect(memory.scope()).toBe('this');
    expect(listener).toHaveBeenCalledOnce();
  });

  it('clears the in-memory copy even when storage refused writes and throws on remove', () => {
    const memory = createWorkspaceMemory(() => ({
      getItem: full,
      setItem: full,
      removeItem: full,
    }));
    memory.remember('lab');
    memory.rememberScope('all');
    memory.reset();
    expect(memory.workspace()).toBeNull();
    expect(memory.scope()).toBe('this');
  });
});
