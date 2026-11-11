import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readDraft, writeDraft } from '../docs/draft';
import { createSaverRegistry } from './saverRegistry';

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  });
});
afterEach(() => vi.unstubAllGlobals());

const old = { updatedAt: 't1', body: 'old' };
const newer = { updatedAt: 't2', body: 'newer' };
const never = () => new Promise<void>(() => undefined);

describe('saver registry bases', () => {
  it('restores a draft with the base it was typed on, not the reopened row', () => {
    writeDraft('note', 'n1', 'typed offline', old);
    const entry = createSaverRegistry('note', 600).acquire('n1', never, newer);
    expect(entry.saver.peek()).toBe('typed offline');
    expect(entry.base).toEqual(old);
    expect(readDraft('note', 'n1')).toEqual({ body: 'typed offline', base: old });
    entry.saver.dispose();
  });

  it('gives a legacy draft no base', () => {
    store.set('cache-draft:note:n1', 'plain');
    const entry = createSaverRegistry('note', 600).acquire('n1', never, newer);
    expect(entry.base).toBeNull();
    entry.saver.dispose();
  });

  it('keeps the base of pending text when another editor opens', () => {
    const registry = createSaverRegistry('note', 600);
    const first = registry.acquire('n1', never, old);
    first.saver.set('typed');
    const second = registry.acquire('n1', never, newer);
    expect(second).toBe(first);
    expect(second.base).toEqual(old);
    first.saver.dispose();
  });

  it('takes the opened row when nothing is pending', () => {
    const registry = createSaverRegistry('note', 600);
    registry.acquire('n1', never, old);
    expect(registry.acquire('n1', never, newer).base).toEqual(newer);
  });

  it('keeps a base that moved while an editor is open, whatever the next render passes', () => {
    const registry = createSaverRegistry('note', 600);
    const entry = registry.acquire('n1', never, old);
    const release = registry.mount(entry);
    entry.base = newer;
    expect(registry.acquire('n1', never, old).base).toEqual(newer);
    release();
    entry.saver.dispose();
  });
});
