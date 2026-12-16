import { describe, expect, it } from 'vitest';
import { chunksOf } from '../ai/own/chunks';
import { matchesQuery, searchRows } from '../search/local';
import { makeSnippet } from '../search/rank';

const ID = '0b7f6c1e-2a3d-4e5f-8a9b-0c1d2e3f4a5b';
const body = `![](cache-image:${ID} "header")\nshopping list\n![sunset over the bay](cache-image:${ID})`;

describe('image tokens stay out of AI and search', () => {
  it('pieces hold the caption, never the token', () => {
    const [piece] = chunksOf('notes:a', 'Title', body);
    expect(piece?.content).toBe('shopping list\nsunset over the bay');
  });

  it('on-device search matches captions, not ids', () => {
    expect(matchesQuery('sunset', '', body)).toBe(true);
    expect(matchesQuery('image', '', body)).toBe(false);
    expect(matchesQuery(ID.slice(0, 8), '', body)).toBe(false);
    const row = { id: 'a', title: 't', body, updated_at: '2026-12-16T00:00:00Z' };
    expect(searchRows('cache', { notes: [row], docs: [] }, 10)).toEqual([]);
    expect(makeSnippet(body, ['bay'])).not.toContain('cache-image');
  });
});
