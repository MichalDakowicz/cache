import { describe, expect, it } from 'vitest';
import { addTagToBody, cleanTag } from './addTag';

describe('cleanTag', () => {
  it('lowercases and drops the hash and stray characters', () => {
    expect(cleanTag(' #Home Lab! ')).toBe('homelab');
    expect(cleanTag('a-b-')).toBe('a-b');
    expect(cleanTag('###')).toBe('');
  });
});

describe('addTagToBody', () => {
  it('goes after the last line of plain text', () => {
    expect(addTagToBody('Title\nSome words', 'ideas')).toBe('Title\nSome words #ideas');
  });

  it('takes a line of its own after a list or a rule', () => {
    expect(addTagToBody('Title\n- [ ] a', 'ideas')).toBe('Title\n- [ ] a\n#ideas');
    expect(addTagToBody('Title\n---', 'ideas')).toBe('Title\n---\n#ideas');
  });

  it('leaves a body that has the tag, and starts an empty one', () => {
    expect(addTagToBody('x #ideas', 'IDEAS')).toBe('x #ideas');
    expect(addTagToBody('', 'ideas')).toBe('#ideas');
  });

  it('ignores an empty name', () => {
    expect(addTagToBody('x', '#')).toBe('x');
  });
});
