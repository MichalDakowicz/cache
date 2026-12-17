import { describe, expect, it } from 'vitest';
import { serializeImageToken, stripImageTokens } from '@cache/core';

const id = '00000001-0000-4000-8000-000000000000';

describe('copied text', () => {
  it('has captions for image lines, and none for those without one', () => {
    const body = `a\n${serializeImageToken({ id, place: 'text', caption: 'road' })}\n${serializeImageToken({ id, place: 'header', caption: '' })}\nb`;
    expect(stripImageTokens(body)).toBe('a\nroad\nb');
  });
});
