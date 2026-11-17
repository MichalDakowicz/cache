import { describe, expect, it } from 'vitest';
import { restoreDraft } from './captureDraft';

const lost = { title: 'Cabin', body: 'wood', pinned: true };

describe('restoreDraft', () => {
  it('puts the lost text back into an empty bar', () => {
    expect(restoreDraft({ title: '', body: '', pinned: false }, lost)).toEqual(lost);
  });

  it('keeps what was typed since below the lost text', () => {
    const next = restoreDraft({ title: 'New', body: 'more', pinned: false }, lost);
    expect(next.title).toBe('Cabin');
    expect(next.body).toBe('wood\nNew\nmore');
    expect(next.pinned).toBe(true);
  });
});
