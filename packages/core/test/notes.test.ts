import { describe, expect, it } from 'vitest';
import {
  deriveNoteTitle,
  deriveTitle,
  extractTags,
  parseChecklist,
  toggleChecklistItem,
} from '../src/notes';
import { applyListOptions, rowToNote, type Filterable } from '../src/notes/query';

describe('extractTags', () => {
  it('finds unicode tags, lowercased and unique', () => {
    expect(extractTags('Zakupy #Praca i #żółć #praca #a-b-')).toEqual(['praca', 'żółć', 'a-b']);
  });
  it('skips code, urls, headings, numbers and mid-word hashes', () => {
    const body = '# Heading\n`#inline` https://x.dev/page#frag\n```\n#fenced\n```\nissue #123 a#b';
    expect(extractTags(body)).toEqual([]);
  });
});

describe('deriveTitle', () => {
  it('uses the first non-empty line without markdown markers', () => {
    expect(deriveTitle('\n\n## Plan dnia\nrest')).toBe('Plan dnia');
    expect(deriveTitle('- [ ] kupić mleko')).toBe('kupić mleko');
    expect(deriveTitle('')).toBe('');
  });
  it('caps long titles', () => {
    expect(deriveTitle('x'.repeat(200))).toHaveLength(80);
  });
});

describe('checklist', () => {
  const body = '- [ ] a\n- [x] b\n```\n- [ ] code\n```\n* [X] c';
  it('parses items outside code fences', () => {
    expect(parseChecklist(body)).toEqual([
      { index: 0, text: 'a', checked: false },
      { index: 1, text: 'b', checked: true },
      { index: 2, text: 'c', checked: true },
    ]);
  });
  it('toggles the nth item only', () => {
    expect(toggleChecklistItem(body, 0).split('\n')[0]).toBe('- [x] a');
    expect(toggleChecklistItem(body, 1).split('\n')[1]).toBe('- [ ] b');
    expect(toggleChecklistItem(body, 2).split('\n')[5]).toBe('* [ ] c');
    expect(toggleChecklistItem(body, 9)).toBe(body);
  });
});

describe('applyListOptions', () => {
  const recorder = () => {
    const calls: unknown[][] = [];
    const q: Filterable<unknown> & Record<string, unknown> = {} as never;
    for (const name of ['is', 'not', 'order', 'in', 'textSearch']) {
      q[name] = (...args: unknown[]) => {
        calls.push([name, ...args]);
        return q;
      };
    }
    return { q: q as never as Filterable<never>, calls };
  };
  const run = (o: Parameters<typeof applyListOptions>[1]) => {
    const r = recorder();
    applyListOptions(r.q as never, o);
    return r.calls;
  };

  it('notes view hides archived and trashed, pinned first then newest', () => {
    expect(run({ view: 'notes' })).toEqual([
      ['is', 'trashed_at', null],
      ['is', 'archived_at', null],
      ['order', 'pinned', { ascending: false }],
      ['order', 'updated_at', { ascending: false }],
    ]);
  });
  it('archive and trash views', () => {
    expect(run({ view: 'archive' }).slice(0, 2)).toEqual([
      ['is', 'trashed_at', null],
      ['not', 'archived_at', 'is', null],
    ]);
    expect(run({ view: 'trash' })[0]).toEqual(['not', 'trashed_at', 'is', null]);
  });
  it('adds full-text search for a non-blank query', () => {
    expect(run({ view: 'notes', query: ' milk ' })).toContainEqual([
      'textSearch',
      'fts',
      'milk',
      { type: 'websearch', config: 'simple' },
    ]);
    expect(run({ view: 'notes', query: '  ' }).some((c) => c[0] === 'textSearch')).toBe(false);
  });
});

describe('helpers', () => {
  it('maps a row with joined tags', () => {
    const n = rowToNote({
      id: '1',
      title: 't',
      body: '- [ ] a #z #b',
      pinned: true,
      tint: 'sage',
      remind_at: null,
      archived_at: null,
      trashed_at: null,
      created_at: 'c',
      updated_at: 'u',
      note_tags: [{ tags: { name: 'z' } }, { tags: { name: 'b' } }, { tags: null }],
    });
    expect(n).toMatchObject({ tags: ['b', 'z'], pinned: true, tint: 'sage', updatedAt: 'u' });
    expect(n.checklist).toHaveLength(1);
  });
});

describe('deriveNoteTitle', () => {
  it('is empty for a body that starts with a blank line, otherwise the derived title', () => {
    expect(deriveNoteTitle('\nbody only')).toBe('');
    expect(deriveNoteTitle('Title\nbody')).toBe('Title');
    expect(deriveNoteTitle('one line')).toBe('one line');
  });
});

describe('deriveNoteTitle for list-first and legacy bodies', () => {
  it('keeps the old title for a list or fence start, even after a blank line', () => {
    expect(deriveNoteTitle('- [ ] milk\n- [ ] eggs')).toBe('milk');
    expect(deriveNoteTitle('\n- [ ] milk')).toBe('milk');
    expect(deriveNoteTitle('```\nls\n```\nnotes')).toBe('ls');
  });
  it('is empty for a blank first line followed by plain text', () => {
    expect(deriveNoteTitle('\n\nbody')).toBe('');
    expect(deriveNoteTitle('  \nbody')).toBe('');
    expect(deriveNoteTitle('')).toBe('');
  });
});
