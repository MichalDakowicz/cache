import { describe, expect, it } from 'vitest';
import { matchesQuery, searchRows } from './local';
import { MARK_START } from './types';

const row = (id: string, title: string, body: string, updated = '2026-11-01T10:00:00Z') => ({
  id,
  title,
  body,
  updated_at: updated,
});

describe('matchesQuery', () => {
  const m = (q: string, body: string, title = '') => matchesQuery(q, title, body);

  it('needs every plain word, in any order', () => {
    expect(m('nas backup', 'backup of the NAS')).toBe(true);
    expect(m('nas backup', 'only the nas')).toBe(false);
  });

  it('matches whole words, except the last one is a prefix', () => {
    expect(m('back', 'backup plan')).toBe(true);
    expect(m('back plan', 'backup plan')).toBe(false);
    expect(m('"back"', 'backup plan')).toBe(false);
  });

  it('matches title or body', () => {
    expect(m('router', 'x', 'Router notes')).toBe(true);
  });

  it('keeps a quoted phrase together', () => {
    expect(m('"nas backup"', 'the nas backup runs')).toBe(true);
    expect(m('"nas backup"', 'backup of the nas')).toBe(false);
  });

  it('drops what follows a minus', () => {
    expect(m('nas -old', 'nas old drive')).toBe(false);
    expect(m('nas -old', 'nas new drive')).toBe(true);
  });

  it('accepts either side of or', () => {
    expect(m('cat or dog', 'a dog')).toBe(true);
    expect(m('cat or dog', 'a bird')).toBe(false);
  });

  it('finds nothing for an empty or negated-only query', () => {
    expect(m('', 'anything')).toBe(false);
    expect(m('-old', 'new')).toBe(false);
  });
});

describe('searchRows', () => {
  it('ranks title hits first, then recency, and marks the hits', () => {
    const found = searchRows(
      'nas',
      {
        notes: [row('a', '', 'my nas', '2026-11-02T00:00:00Z'), row('b', 'Nas', 'x')],
        docs: [row('c', '', 'nas again', '2026-11-03T00:00:00Z')],
      },
      10,
    );
    expect(found.map((r) => `${r.kind}:${r.id}`)).toEqual(['note:b', 'doc:c', 'note:a']);
    expect(found[1]?.snippet).toContain(`${MARK_START}nas`);
  });

  it('cuts to the limit', () => {
    const notes = ['a', 'b', 'c'].map((id) => row(id, '', 'nas'));
    expect(searchRows('nas', { notes, docs: [] }, 2)).toHaveLength(2);
  });
});
