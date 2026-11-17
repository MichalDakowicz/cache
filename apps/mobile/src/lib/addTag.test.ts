import { describe, expect, it } from 'vitest';
import { addTagToBody, cleanTag, hasTag } from './addTag';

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

  it('is a no-op for a tag the body has, wherever it stands', () => {
    expect(addTagToBody('Title\n- [ ] a\n#qa', 'qa')).toBe('Title\n- [ ] a\n#qa');
    expect(addTagToBody('Title #qa\n', 'qa')).toBe('Title #qa\n');
    expect(addTagToBody('x #qa  \n\n', '#QA')).toBe('x #qa  \n\n');
  });

  it('does not stick a typed name onto an existing tag', () => {
    expect(addTagToBody('x #qa', 'qaqa')).toBe('x #qa #qaqa');
  });

  it('adds after trailing whitespace is trimmed', () => {
    expect(addTagToBody('Title\nwords  \n\n', 'qa')).toBe('Title\nwords #qa');
    expect(addTagToBody('Title\n- [ ] a \n', 'qa')).toBe('Title\n- [ ] a\n#qa');
  });
});

describe('hasTag', () => {
  it('matches the cleaned name', () => {
    expect(hasTag(['qa', 'home'], ' #QA ')).toBe(true);
    expect(hasTag(['qa'], 'qaqa')).toBe(false);
    expect(hasTag(['qa'], '#')).toBe(false);
  });
});
