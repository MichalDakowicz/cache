import { describe, expect, it } from 'vitest';
import {
  canBack,
  canForward,
  closeStep,
  current,
  pushed,
  replaced,
  restoredLog,
  startLog,
} from './navLog';

const LIST = '#/notes';
const A = '#/notes/n/a';
const B = '#/notes/n/b';
const D = '#/notes/d/d1';

describe('navLog', () => {
  it('starts with nowhere to go', () => {
    const log = startLog(LIST);
    expect([canBack(log), canForward(log)]).toEqual([false, false]);
  });
  it('enables Back after a push and Forward after stepping back', () => {
    const log = pushed(startLog(LIST), A);
    expect(current(log)).toBe(A);
    expect([canBack(log), canForward(log)]).toEqual([true, false]);
    const back = { ...log, i: 0 };
    expect([canBack(back), canForward(back)]).toEqual([false, true]);
  });
  it('drops the forward entries on a new push', () => {
    const log = pushed({ ...pushed(pushed(startLog(LIST), A), B), i: 1 }, D);
    expect(log.stack).toEqual([LIST, A, D]);
  });
  it('replaces in place', () => {
    expect(replaced(pushed(startLog(LIST), A), LIST).stack).toEqual([LIST, LIST]);
  });
  it('restores a stored log only when it matches the page', () => {
    const stored = { stack: [LIST, A], i: 1 };
    expect(restoredLog(stored, 1, A)).toEqual(stored);
    expect(restoredLog(stored, 1, B)).toBeNull();
    expect(restoredLog(stored, undefined, A)).toBeNull();
    expect(restoredLog(null, 0, A)).toBeNull();
    expect(restoredLog({ stack: [1] }, 0, A)).toBeNull();
  });
});

describe('closeStep', () => {
  it('goes back to the list it came from', () => {
    expect(closeStep(pushed(startLog(LIST), A), 'note')).toBe('back');
    expect(closeStep(pushed(startLog(LIST), D), 'doc')).toBe('back');
  });
  it('replaces when the entry before is another note, so history does not bloat', () => {
    expect(closeStep(pushed(pushed(startLog(LIST), A), B), 'note')).toBe('replace');
  });
  it('replaces on a reload straight into a note', () => {
    expect(closeStep(startLog(A), 'note')).toBe('replace');
  });
  it('goes back from a note opened over a doc, but not from a doc over a doc', () => {
    expect(closeStep(pushed(pushed(startLog(LIST), D), A), 'note')).toBe('back');
    expect(closeStep(pushed(pushed(startLog(LIST), D), '#/notes/d/d2'), 'doc')).toBe('replace');
  });
  it('does nothing when that kind is not showing', () => {
    expect(closeStep(startLog(LIST), 'note')).toBeNull();
    expect(closeStep(pushed(startLog(LIST), D), 'note')).toBeNull();
  });
});
