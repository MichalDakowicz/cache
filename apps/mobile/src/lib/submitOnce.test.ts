import { describe, expect, it } from 'vitest';
import { createSubmitOnce } from './submitOnce';

describe('createSubmitOnce', () => {
  it('lets the first submit through and refuses the rest, in the same tick', () => {
    const take = createSubmitOnce();
    expect([take(), take(), take()]).toEqual([true, false, false]);
  });
  it('is one per card: a new guard starts open', () => {
    createSubmitOnce()();
    expect(createSubmitOnce()()).toBe(true);
  });
});
