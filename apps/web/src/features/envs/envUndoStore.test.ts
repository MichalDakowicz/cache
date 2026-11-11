import { afterEach, describe, expect, it, vi } from 'vitest';
import { dropEnvUndo, holdUndo, takeUndo } from './envUndoStore';

afterEach(() => {
  dropEnvUndo();
  vi.useRealTimers();
});

describe('env undo store', () => {
  it('gives the value back once', () => {
    const t = holdUndo({ a: 1 });
    expect(takeUndo(t)).toEqual({ a: 1 });
    expect(takeUndo(t)).toBeUndefined();
  });
  it('lets a newer hold replace the older', () => {
    const a = holdUndo('one');
    const b = holdUndo('two');
    expect(takeUndo(a)).toBeUndefined();
    expect(takeUndo(b)).toBe('two');
  });
  it('is gone after a lock and after a while', () => {
    const t = holdUndo('x');
    dropEnvUndo();
    expect(takeUndo(t)).toBeUndefined();
    vi.useFakeTimers();
    const u = holdUndo('y');
    vi.advanceTimersByTime(13_000);
    expect(takeUndo(u)).toBeUndefined();
  });
});

describe('pending import', () => {
  it('is kept until cleared, and a taken undo does not touch it', async () => {
    const { holdImport, pendingImport, clearImport, dropEnvHeld } = await import('./envUndoStore');
    holdImport('matro', 'matro.env', 'KEY=fake-value-1\n');
    takeUndo(holdUndo('x'));
    expect(pendingImport()).toEqual({
      name: 'matro',
      fileName: 'matro.env',
      text: 'KEY=fake-value-1\n',
    });
    clearImport();
    expect(pendingImport()).toBeNull();
    holdImport('a', '.env', 'B=fake-value-2');
    dropEnvHeld();
    expect(pendingImport()).toBeNull();
  });
});
