import { describe, expect, it } from 'vitest';
import { restoreDraft, resumeCapture } from '../src/noteWork/captureDraft';

const lost = { title: 'Groceries', body: 'milk', pinned: true };

describe('restoreDraft', () => {
  it('puts the lost draft back into an empty bar', () => {
    expect(restoreDraft({ title: '', body: '', pinned: false }, lost)).toEqual(lost);
  });

  it('treats whitespace as empty', () => {
    expect(restoreDraft({ title: ' ', body: '\n', pinned: false }, lost)).toEqual(lost);
  });

  it('keeps what was typed since, below the lost text', () => {
    expect(restoreDraft({ title: 'Next', body: 'idea', pinned: false }, lost)).toEqual({
      title: 'Groceries',
      body: 'milk\nNext\nidea',
      pinned: true,
    });
  });
});

describe('resumeCapture', () => {
  const typed = { title: 'T', body: 'b', pinned: false };

  it('puts a plain draft back', () => {
    expect(resumeCapture(typed, false)).toBe('restore');
    expect(resumeCapture(typed, true)).toBe('restore');
  });

  it('drops a draft whose note is already in the copy: it would be saved twice', () => {
    expect(resumeCapture({ ...typed, noteId: 'n1' }, true)).toBe('drop');
  });

  it('puts the text back when the save never landed', () => {
    expect(resumeCapture({ ...typed, noteId: 'n1' }, false)).toBe('restore');
  });
});
