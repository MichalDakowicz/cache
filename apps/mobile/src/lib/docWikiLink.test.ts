import { describe, expect, it } from 'vitest';
import { resolveWikiLink } from './docWikiLink';

const item = (
  id: string,
  title: string,
  updatedAt = '2026-01-01',
  trashedAt: string | null = null,
) => ({
  id,
  title,
  body: '',
  updatedAt,
  trashedAt,
});

describe('resolveWikiLink', () => {
  it('opens the note before a doc of the same name', () => {
    expect(resolveWikiLink('NAS', 'd0', [item('n1', 'nas')], [item('d1', 'NAS')])).toMatchObject({
      kind: 'note',
      id: 'n1',
    });
  });
  it('falls back to a doc, never the doc itself', () => {
    expect(resolveWikiLink('NAS', 'd0', [], [item('d1', 'NAS')])).toMatchObject({
      kind: 'doc',
      id: 'd1',
    });
    expect(resolveWikiLink('NAS', 'd1', [], [item('d1', 'NAS')])).toBeNull();
  });
  it('does nothing when nothing matches or the match is trashed', () => {
    expect(resolveWikiLink('x', 'd0', [item('n', 'y')], [])).toBeNull();
    expect(resolveWikiLink('y', 'd0', [item('n', 'y', '2026-01-01', '2026-02-01')], [])).toBeNull();
  });
});
