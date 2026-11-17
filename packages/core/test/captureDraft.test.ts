import { describe, expect, it } from 'vitest';
import { restoreDraft } from '../src/noteWork/captureDraft';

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
