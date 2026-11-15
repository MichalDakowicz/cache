import { describe, expect, it } from 'vitest';
import { DEFAULT_SAVE_CHOICE, type Turn } from '@cache/core';
import { saveTexts } from './saveText';

const turn: Turn = {
  id: 't',
  position: 0,
  question: 'What is\nRAID 1?',
  answer: 'Mirroring [1].',
  sources: [{ n: 1, kind: 'note', id: 'n', title: 'NAS', heading: '', snippet: '', line: null }],
  state: 'done',
  fromNotes: true,
  model: 'm',
  mode: 'ask',
  research: null,
  tools: null,
  local: false,
  createdAt: '',
};

describe('what Save writes', () => {
  it('puts the question on one title line, for a note and a doc', () => {
    const t = saveTexts(turn, DEFAULT_SAVE_CHOICE);
    expect(t?.note).toBe('What is RAID 1?\nMirroring [1].\n\n## Sources\n- [1] [[NAS]]');
    expect(t?.doc.startsWith('# What is RAID 1?\n\nMirroring [1].')).toBe(true);
  });

  it('has nothing to save when no switch leaves any text', () => {
    const off = { ...DEFAULT_SAVE_CHOICE, title: false, answer: false, sources: false };
    expect(saveTexts(turn, off)).toBeNull();
    expect(saveTexts(turn, { ...off, sources: true })).not.toBeNull();
  });
});
