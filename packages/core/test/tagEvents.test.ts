import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTagEvents } from '../src/sync/tagEvents';

afterEach(() => vi.useRealTimers());

describe('createTagEvents', () => {
  it('reads the note or doc a tag link belongs to', () => {
    const read = vi.fn();
    const events = createTagEvents(read, vi.fn(), 500);
    events.handle({ table: 'notes', type: 'insert', id: 'n1' });
    events.handle({ table: 'docs', type: 'delete', id: 'd1' });
    expect(read).toHaveBeenCalledWith('notes', { type: 'update', id: 'n1' });
    expect(read).toHaveBeenCalledWith('docs', { type: 'update', id: 'd1' });
  });

  it('pulls once after a burst of renames or deletes, and not for a new or unchanged tag', () => {
    vi.useFakeTimers();
    const pull = vi.fn();
    const events = createTagEvents(vi.fn(), pull, 500);
    events.handle({ table: 'tags', type: 'insert', id: 't0' });
    events.handle({ table: 'tags', type: 'update', id: 't9' });
    events.handle({ table: 'tags', type: 'update', id: 't1', renamed: true });
    vi.advanceTimersByTime(300);
    events.handle({ table: 'tags', type: 'delete', id: 't2' });
    vi.advanceTimersByTime(499);
    expect(pull).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(pull).toHaveBeenCalledTimes(1);
  });

  it('drops a waiting pull when cancelled', () => {
    vi.useFakeTimers();
    const pull = vi.fn();
    const events = createTagEvents(vi.fn(), pull, 500);
    events.handle({ table: 'tags', type: 'delete', id: 't1' });
    events.cancel();
    vi.advanceTimersByTime(1000);
    expect(pull).not.toHaveBeenCalled();
  });

  it('does not pull for a tag update that left the name alone', () => {
    vi.useFakeTimers();
    const pull = vi.fn();
    const events = createTagEvents(vi.fn(), pull, 500);
    events.handle({ table: 'tags', type: 'update', id: 't1' });
    events.handle({ table: 'tags', type: 'update', id: 't1', renamed: false });
    vi.advanceTimersByTime(1000);
    expect(pull).not.toHaveBeenCalled();
  });
});
