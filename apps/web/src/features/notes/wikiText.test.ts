import { describe, expect, it } from 'vitest';
import { insertWikilink, linkAt, opensWikilink, splitWikilinks, wikilinkRanges } from './wikiText';

describe('wikilink text', () => {
  it('opens the picker only right after [[', () => {
    expect(opensWikilink('see [[', 6)).toBe(true);
    expect(opensWikilink('see [', 5)).toBe(false);
    expect(opensWikilink('see [[x', 7)).toBe(false);
  });
  it('replaces the typed [[ and keeps the caret after the link', () => {
    expect(insertWikilink('see [[ now', 6, 'NAS')).toEqual({ text: 'see [[NAS]] now', offset: 11 });
    expect(insertWikilink('see ', 4, 'NAS')).toEqual({ text: 'see [[NAS]]', offset: 11 });
  });
  it('splits text around links', () => {
    expect(splitWikilinks('a [[NAS]] b')).toEqual([
      { text: 'a ' },
      { text: 'NAS', link: 'NAS' },
      { text: ' b' },
    ]);
    expect(splitWikilinks('plain')).toEqual([{ text: 'plain' }]);
  });
  it('finds link ranges and the link under the caret', () => {
    expect(wikilinkRanges('a [[NAS]] b [[X]]')).toEqual([
      [2, 9],
      [12, 17],
    ]);
    expect(linkAt('a [[NAS]] b', 5)).toBe('NAS');
    expect(linkAt('a [[NAS]] b', 10)).toBeNull();
    expect(linkAt('a [[NAS]] b', 2)).toBeNull();
    expect(linkAt('a [[NAS]] b', 9)).toBeNull();
  });
});
