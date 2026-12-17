import { describe, expect, it, vi } from 'vitest';

vi.mock('../sync/forgetHooks', () => ({ onForget: () => undefined }));
import {
  askNewNote,
  bindOpenDoc,
  closeDoc,
  isOpen,
  nav,
  newDoc,
  takeNewNote,
  underHidden,
} from './noteNav';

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

describe('the screens under an open note or doc', () => {
  const base = { openId: null, openDoc: null, covering: false };
  const doc = { kind: 'existing', id: 'd', from: null } as const;

  it('leave the screen reader as soon as a note or a doc is open', () => {
    expect(isOpen(base)).toBe(false);
    expect(isOpen({ ...base, openId: 'n' })).toBe(true);
    expect(isOpen({ ...base, openDoc: doc })).toBe(true);
  });

  it('are hidden outright only once the open one covers the window', () => {
    expect(underHidden({ ...base, openDoc: doc })).toBe(false);
    expect(underHidden({ ...base, openDoc: doc, covering: true })).toBe(true);
    expect(underHidden({ ...base, openId: 'n', covering: true })).toBe(true);
    // a close shows them in the same frame, before the grow hook clears the flag
    expect(underHidden({ ...base, covering: true })).toBe(false);
  });
});
