import { describe, expect, it, vi } from 'vitest';
import { findScopeNow } from './findScope';
import { currentFinder, registerFinder, seedFromSelection, type OpenFinder } from './openFinder';

const finder = (kind: 'note' | 'doc'): OpenFinder => ({
  kind,
  lines: () => [],
  goto: () => undefined,
  root: () => ({ isConnected: true }) as HTMLElement,
});

describe('open finder', () => {
  it('is empty with nothing open, and the latest open one wins', () => {
    expect(currentFinder()).toBeNull();
    const doc = finder('doc');
    const note = finder('note');
    const offDoc = registerFinder(doc);
    expect(currentFinder()).toBe(doc);
    const offNote = registerFinder(note);
    expect(currentFinder()).toBe(note);
    offNote();
    expect(currentFinder()).toBe(doc);
    offDoc();
    expect(currentFinder()).toBeNull();
  });

  it('is not open once the page unmounts, starts closing, or leaves the screen', () => {
    // open doc, then Settings: the doc is gone, so Ctrl F has no doc scope
    const doc = finder('doc');
    const off = registerFinder(doc);
    off();
    expect(findScopeNow()).toBeNull();
    const gone = { ...finder('doc'), root: () => ({ isConnected: false }) as HTMLElement };
    const offGone = registerFinder(gone);
    expect(currentFinder()).toBeNull();
    expect(findScopeNow()).toBeNull();
    offGone();
  });

  it('does not count on another screen while the doc stays mounted', () => {
    vi.stubGlobal('getSelection', () => null);
    const off = registerFinder(finder('doc'));
    expect(findScopeNow(() => 'settings')).toBeNull();
    expect(findScopeNow(() => 'notes')?.finder.kind).toBe('doc');
    const hidden = {
      ...finder('doc'),
      root: () => ({ isConnected: true, checkVisibility: () => false }) as unknown as HTMLElement,
    };
    off();
    vi.unstubAllGlobals();
    const offHidden = registerFinder(hidden);
    expect(currentFinder()).toBeNull();
    offHidden();
  });

  it('starts the query with the selection, first line only', () => {
    expect(seedFromSelection('  milk  ')).toBe('milk');
    expect(seedFromSelection('\nfirst\nsecond')).toBe('first');
    expect(seedFromSelection('')).toBe('');
  });
});
