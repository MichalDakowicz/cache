import { describe, expect, it, vi } from 'vitest';
import type { KeyValueStore } from '@cache/core';
import { createResettableMemory } from './resettableMemory';

const make = (refuse = false) => {
  const data = new Map<string, string>();
  const store: KeyValueStore = {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => {
      if (refuse) throw new Error('full');
      data.set(k, v);
    },
    removeItem: (k) => void data.delete(k),
  };
  return { data, memory: createResettableMemory(() => store) };
};

describe('createResettableMemory', () => {
  it('remembers like the shared memory', () => {
    const { memory } = make();
    memory.remember('lab');
    memory.rememberScope('all');
    expect([memory.workspace(), memory.scope()]).toEqual(['lab', 'all']);
  });
  it('starts over after a reset, even when the store refused the write and held it in memory only', () => {
    const { data, memory } = make(true);
    memory.remember('lab');
    memory.rememberScope('all');
    data.clear();
    expect(memory.workspace()).toBe('lab');
    memory.reset();
    expect([memory.workspace(), memory.scope()]).toEqual([null, 'this']);
  });
  it('keeps its listeners across a reset and tells them', () => {
    const { memory } = make();
    const listener = vi.fn();
    memory.subscribe(listener);
    memory.reset();
    expect(listener).toHaveBeenCalledOnce();
    memory.remember('a');
    expect(listener).toHaveBeenCalledTimes(2);
  });
});
