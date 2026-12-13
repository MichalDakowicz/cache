import { describe, expect, it, vi } from 'vitest';

vi.mock('../sync/forgetHooks', () => ({ onForget: () => undefined }));
import { askNewNote, bindOpenDoc, closeDoc, nav, newDoc, takeNewNote } from './noteNav';

describe('binding a new doc', () => {
  it('ignores a late create from another route', () => {
    newDoc();
    const first = nav.get().openDoc;
    if (first?.kind !== 'new') throw new Error('expected new route');
    newDoc();
    const second = nav.get().openDoc;
    if (second?.kind !== 'new') throw new Error('expected new route');
    bindOpenDoc(first.key, 'old');
    expect(nav.get().openDoc).toEqual(second);
    bindOpenDoc(second.key, 'current');
    expect(nav.get().openDoc).toEqual({ kind: 'existing', id: 'current', from: null });
    closeDoc();
  });
});

describe('a new note asked for from elsewhere', () => {
  it('opens the bar once per ask: a rerender takes nothing until a fresh ask', () => {
    askNewNote();
    expect(takeNewNote()).toBe(true);
    expect(takeNewNote()).toBe(false);
    askNewNote();
    expect(takeNewNote()).toBe(true);
    expect(nav.get().newNote).toBe(0);
  });
});
