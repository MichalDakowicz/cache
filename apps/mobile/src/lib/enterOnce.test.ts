import { describe, expect, it } from 'vitest';
import { createEnterOnce } from './enterOnce';

describe('one Enter per caret', () => {
  it('drops the key-up submit of a hardware Enter until the input gets the caret again', () => {
    const once = createEnterOnce();
    expect(once.take()).toBe(true);
    expect(once.take()).toBe(false);
    once.arm();
    expect(once.take()).toBe(true);
  });
});
