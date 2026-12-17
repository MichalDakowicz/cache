import { describe, expect, it } from 'vitest';
import { captureIdOf } from './captureStage';

describe('the id a capture starts with', () => {
  it("is the draft's own id, the id of a save that may not have landed, else a fresh one", () => {
    expect(captureIdOf(null, 'fresh')).toBe('fresh');
    expect(captureIdOf({ title: '', body: 'x', pinned: false, id: 'cap' }, 'fresh')).toBe('cap');
    expect(captureIdOf({ title: '', body: 'x', pinned: false, id: 'cap', noteId: 'n' }, 'f')).toBe(
      'n',
    );
  });
});
