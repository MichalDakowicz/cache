import { describe, expect, it } from 'vitest';
import { plainSnippet, snippetSegments } from './snippet';

describe('snippet markers', () => {
  it('splits into plain and hit runs', () => {
    expect(snippetSegments('to the nas every night')).toEqual([
      { text: 'to the ', hit: false },
      { text: 'nas', hit: true },
      { text: ' every ', hit: false },
      { text: 'night', hit: true },
    ]);
    expect(snippetSegments('nas box')[0]).toEqual({ text: 'nas', hit: true });
    expect(snippetSegments('plain')).toEqual([{ text: 'plain', hit: false }]);
  });
  it('strips markers', () => {
    expect(plainSnippet('a b c')).toBe('a b c');
  });
});
