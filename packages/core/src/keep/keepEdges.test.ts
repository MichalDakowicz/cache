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
  it('keeps a titled note and an untitled one with the same words apart, both ways', () => {
    expect(dupes('foo', '\nfoo')).toBe(false);
    expect(dupes('\nfoo', 'foo')).toBe(false);
    expect(dupes('\nfoo', '\nfoo')).toBe(true);
  });

  it('ignores line ends and trailing space only', () => {
    expect(dupes('a\nb', 'a\r\nb  \r\n\r\n')).toBe(true);
    expect(dupes('a\nb', 'a\n b')).toBe(false);
    expect(dupes('a\nb', '  a\nb')).toBe(false);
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
