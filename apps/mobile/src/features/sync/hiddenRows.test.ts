import { describe, expect, it } from 'vitest';
import { hideRow, hiddenIds, showRow } from './hiddenRows';
import { runForgetHooks } from './forgetHooks';

describe('hiddenRows', () => {
  it('hides a row until it is shown again', () => {
    hideRow('a');
    hideRow('b');
    expect([...hiddenIds()]).toEqual(['a', 'b']);
    showRow('a');
    expect([...hiddenIds()]).toEqual(['b']);
    showRow('missing');
    expect([...hiddenIds()]).toEqual(['b']);
  });

  it('forgets every hidden row when the copy is forgotten', () => {
    hideRow('c');
    runForgetHooks();
    expect(hiddenIds().size).toBe(0);
  });
});
