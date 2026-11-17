import { describe, expect, it, vi } from 'vitest';
import { createMerging, createPicks } from './stores';

describe('conflicts being merged', () => {
  it('tells listeners when a key starts and stops, and only then', () => {
    const merging = createMerging();
    const on = vi.fn();
    merging.subscribe(on);
    merging.start('notes:a');
    expect(merging.get().has('notes:a')).toBe(true);
    merging.stop('notes:b');
    expect(on).toHaveBeenCalledTimes(1);
    merging.stop('notes:a');
    expect(merging.get().has('notes:a')).toBe(false);
    expect(on).toHaveBeenCalledTimes(2);
  });
});

describe('the picks of open conflicts', () => {
  it('keeps picks per conflict until they are cleared', () => {
    const picks = createPicks();
    expect(picks.get('notes:a').size).toBe(0);
    picks.set('notes:a', new Set(['x']));
    expect(picks.get('notes:a').has('x')).toBe(true);
    expect(picks.get('notes:b').size).toBe(0);
    picks.clear('notes:a');
    expect(picks.get('notes:a').size).toBe(0);
  });

  it('hands back the same empty set until something changes', () => {
    const picks = createPicks();
    expect(picks.get('notes:a')).toBe(picks.get('notes:b'));
  });
});
