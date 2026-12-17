import { describe, expect, it, vi } from 'vitest';
import { createFinished } from './finishedCaptures';

describe('finished captures', () => {
  it('answer from the save while it runs, then from the copy, holding nothing once it is over', async () => {
    const exists = vi.fn(async (id: string) => id === 'a');
    const finished = createFinished(exists);
    finished.track('a', Promise.reject(new Error('no room')));
    expect(await finished.saved('a')).toBe(false);
    expect(exists).not.toHaveBeenCalled();
    finished.over('a');
    expect(await finished.saved('a')).toBe(true);
    expect(exists).toHaveBeenCalledWith('a');
  });

  it('count a capture the copy cannot look up as not saved', async () => {
    const finished = createFinished(() => Promise.reject(new Error('closed')));
    expect(await finished.saved('b')).toBe(false);
  });
});
