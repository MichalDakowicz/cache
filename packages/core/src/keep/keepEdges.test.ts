import { describe, expect, it } from 'vitest';
import { extractTags } from '../notes/text';
import { markKeepDuplicates } from './duplicates';
import type { KeepNote } from './parseNote';
import { toImportNote, type ImportNote } from './toNote';

const NOW = new Date(Date.UTC(2026, 10, 18, 12));
const keep = (over: Partial<KeepNote>): KeepNote => ({
  title: '',
  text: '',
  list: [],
  labels: [],
  color: 'DEFAULT',
  pinned: false,
  archived: false,
  trashed: false,
  createdUsec: null,
  editedUsec: null,
  hasAttachments: false,
  ...over,
});
const note = (body: string): ImportNote => {
  const n = toImportNote(keep({ title: 'x' }), NOW);
  if (!n) throw new Error('no note');
  return { ...n, body };
};
const dupes = (body: string, existing: string) =>
  markKeepDuplicates([note(body)], [existing])[0]?.duplicate;

describe('markKeepDuplicates', () => {
  it('ignores line ends, spacing around lines and blank lines', () => {
    expect(dupes('a\nb', 'a\r\nb  \r\n\r\n')).toBe(true);
    expect(dupes('a\nb', 'a\n b')).toBe(true);
    expect(dupes('Title\ntext', 'Title\n\ntext')).toBe(true);
    expect(dupes('foo', '\nfoo')).toBe(true);
  });

  it('keeps case and words significant', () => {
    expect(dupes('Foo', 'foo')).toBe(false);
    expect(dupes('a b', 'a  b')).toBe(false);
  });

  it('ignores a last line of only tags, on either side', () => {
    expect(dupes('T\ntext\n#home #lab', 'T\ntext')).toBe(true);
    expect(dupes('T\ntext', 'T\ntext\n#home')).toBe(true);
    expect(dupes('T\ntext #home', 'T\ntext')).toBe(false);
  });

  it('marks a re-import of generated bodies, and repeats inside one import', () => {
    const n = toImportNote(keep({ title: 'T', text: 'x', labels: ['Home'] }), NOW);
    const body = n?.body ?? '';
    expect(dupes(body, body)).toBe(true);
    const rows = markKeepDuplicates([note('a'), note('a\n')], []);
    expect(rows.map((r) => r.duplicate)).toEqual([false, true]);
  });
});

describe('labels after an unclosed code fence', () => {
  it.each(['```', '~~~'])('keeps every tag when the text opens %s', (fence) => {
    const n = toImportNote(
      keep({ title: 'T', text: `${fence}js\nlet a = 1`, labels: ['Home', 'Lab'] }),
      NOW,
    );
    expect(extractTags(n?.body ?? '')).toEqual(['home', 'lab']);
  });

  it('leaves a body with no open fence as it was', () => {
    const n = toImportNote(keep({ title: 'T', text: 'body', labels: ['Home'] }), NOW);
    expect(n?.body).toBe('T\nbody\n#home');
  });
});
