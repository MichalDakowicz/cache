import { describe, expect, it } from 'vitest';
import {
  docExcerpt,
  extractOutline,
  isEmptyDoc,
  linkedFrom,
  mentionedIn,
  noteBodyAsDoc,
  readMinutes,
  wordCount,
} from '../src/docs';
import { applyDocListOptions, rowToDoc } from '../src/docs/query';

describe('extractOutline', () => {
  it('lists headings outside code fences', () => {
    const body = '# A\ntext\n## **B**\n```\n# not\n```\n### C ##\n####### no';
    expect(extractOutline(body)).toEqual([
      { level: 1, text: 'A', line: 0 },
      { level: 2, text: 'B', line: 2 },
      { level: 3, text: 'C', line: 6 },
    ]);
  });
});

describe('counts', () => {
  it('counts words, not markers', () => {
    expect(wordCount('# Hi there\n- [ ] one\n---\n')).toBe(3);
  });
  it('reads at 220 words a minute, at least one', () => {
    expect([readMinutes(0), readMinutes(1284), readMinutes(220), readMinutes(221)]).toEqual([
      1, 6, 1, 2,
    ]);
  });
  it('knows an empty doc', () => {
    expect([isEmptyDoc(''), isEmptyDoc('# \n\n'), isEmptyDoc('# a')]).toEqual([true, true, false]);
  });
});

describe('docExcerpt', () => {
  it('skips the title and code, strips markers, caps the length', () => {
    expect(docExcerpt('# T\nThe `stack` runs on [[NAS]].\n```\ncode\n```\n- more')).toBe(
      'The stack runs on NAS. more',
    );
    expect(docExcerpt(`# T\n${'word '.repeat(60)}`).endsWith('…')).toBe(true);
  });
});

describe('noteBodyAsDoc', () => {
  it('turns the first line into a heading unless it already is one', () => {
    expect(noteBodyAsDoc('NAS\nsecond #homelab')).toBe('# NAS\nsecond #homelab');
    expect(noteBodyAsDoc('## Keep\nx')).toBe('## Keep\nx');
    expect(noteBodyAsDoc('- [ ] task\n- [ ] two')).toBe('# task\n- [ ] two');
  });
});

describe('links', () => {
  const item = (id: string, title: string, body = '') => ({ id, title, body, updatedAt: id });
  const notes = [item('1', 'NAS'), item('2', 'Index', 'see [[Self-hosting]]')];
  const docs = [item('3', 'Self-hosting', 'uses [[nas]] and [[Index]] and [[Gone]]')];
  it('resolves what a doc links to, notes first', () => {
    expect(linkedFrom(docs[0]!, notes, docs).map((l) => [l.kind, l.id])).toEqual([
      ['note', '1'],
      ['note', '2'],
    ]);
  });
  it('finds what mentions a doc', () => {
    expect(mentionedIn(docs[0]!, notes, docs).map((l) => l.id)).toEqual(['2']);
    expect(mentionedIn({ id: 'x', title: '' }, notes, docs)).toEqual([]);
  });
});

describe('listing', () => {
  const run = (o: Parameters<typeof applyDocListOptions>[1]) => {
    const calls: unknown[][] = [];
    const q: Record<string, unknown> = {};
    for (const name of ['is', 'not', 'order', 'in', 'textSearch']) {
      q[name] = (...args: unknown[]) => {
        calls.push([name, ...args]);
        return q;
      };
    }
    applyDocListOptions(q as never, o);
    return calls;
  };
  it('hides trashed docs, newest first', () => {
    expect(run({ view: 'docs' })).toEqual([
      ['is', 'trashed_at', null],
      ['order', 'updated_at', { ascending: false }],
    ]);
  });
  it('trash view and search', () => {
    expect(run({ view: 'trash' })[0]).toEqual(['not', 'trashed_at', 'is', null]);
    expect(run({ view: 'docs', query: 'nas' })[1]![0]).toBe('textSearch');
  });
  it('maps a row', () => {
    const doc = rowToDoc({
      id: '1',
      title: 'T',
      body: 'b',
      from_note_id: null,
      trashed_at: null,
      created_at: 'c',
      updated_at: 'u',
      doc_tags: [{ tags: { name: 'b' } }, { tags: { name: 'a' } }, { tags: null }],
    });
    expect(doc.tags).toEqual(['a', 'b']);
  });
});
