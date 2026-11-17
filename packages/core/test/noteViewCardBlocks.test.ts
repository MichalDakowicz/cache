import { describe, expect, it } from 'vitest';
import { cardBlocks } from '../src/noteView/cardBlocks';
import { cardParts } from '../src/noteView/noteText';

const item = (text: string, done = false, level = 0) => ({ text, done, level });

describe('cardBlocks', () => {
  it('keeps note order with each list where it sits', () => {
    const body = 'filmy\nseriale\n---\ngrozne\n- [ ] a\n- [x] b\nanime\n- [ ] c';
    expect(cardBlocks(body)).toEqual([
      { kind: 'text', text: 'filmy\nseriale' },
      { kind: 'rule' },
      { kind: 'text', text: 'grozne' },
      { kind: 'checks', items: [item('a'), item('b', true)] },
      { kind: 'text', text: 'anime' },
      { kind: 'checks', items: [item('c')] },
    ]);
  });

  it('reads indent levels', () => {
    expect(cardBlocks('- [ ] a\n  - [ ] b\n    - [x] c')).toEqual([
      { kind: 'checks', items: [item('a'), item('b', false, 1), item('c', true, 2)] },
    ]);
  });

  it('keeps bullets and numbers inside text', () => {
    expect(cardBlocks('- one\n1. two')).toEqual([{ kind: 'text', text: '- one\n1. two' }]);
  });

  it('shows rules in several spellings but not inside code', () => {
    expect(cardBlocks('a\n***\nb\n_ _ _')).toEqual([
      { kind: 'text', text: 'a' },
      { kind: 'rule' },
      { kind: 'text', text: 'b' },
      { kind: 'rule' },
    ]);
    expect(cardBlocks('```\n---\n- [ ] x\n```')).toEqual([{ kind: 'code', text: '---\n- [ ] x' }]);
  });

  it('puts code between prose and lists', () => {
    expect(cardBlocks('run\n```\nls\n```\n- [ ] x')).toEqual([
      { kind: 'text', text: 'run' },
      { kind: 'code', text: 'ls' },
      { kind: 'checks', items: [item('x')] },
    ]);
  });

  it('shows an unclosed fence as text', () => {
    expect(cardBlocks('```\nls')).toEqual([{ kind: 'text', text: '```\nls' }]);
  });

  it('handles a note that is only a checklist, a blank gap and one line', () => {
    expect(cardBlocks('- [ ] a\n\n- [ ] b')).toEqual([
      { kind: 'checks', items: [item('a'), item('b')] },
    ]);
    expect(cardBlocks('one line')).toEqual([{ kind: 'text', text: 'one line' }]);
    expect(cardBlocks('a\n\n\n\nb')).toEqual([{ kind: 'text', text: 'a\n\nb' }]);
    expect(cardBlocks('')).toEqual([]);
  });
});

describe('cardParts blocks', () => {
  it('leaves the title out and drops a link-only text but keeps the list', () => {
    expect(cardParts({ body: 'T\n---\n- [ ] a', checklist: [] }).blocks).toEqual([
      { kind: 'rule' },
      { kind: 'checks', items: [item('a')] },
    ]);
    expect(cardParts({ body: 'https://a.dev/x', checklist: [] }).blocks).toEqual([]);
  });

  it('shows a one-line note as text', () => {
    expect(cardParts({ body: 'just a thought', checklist: [] }).blocks).toEqual([
      { kind: 'text', text: 'just a thought' },
    ]);
  });
});
