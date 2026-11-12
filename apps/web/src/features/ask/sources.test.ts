import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Source } from '@cache/core';
import {
  groupSources,
  openWeb,
  sourcesToList,
  webUrl,
  type AnySource,
  type WebSource,
} from './sources';

const note: Source = {
  n: 1,
  kind: 'note',
  id: 'a',
  title: 'NAS',
  heading: '',
  snippet: '',
  line: null,
};
const page = (n: number, url = 'https://b.org/x'): WebSource => ({
  n,
  kind: 'web',
  url,
  host: 'b.org',
  title: 'B',
  snippet: 's',
});

afterEach(() => vi.unstubAllGlobals());

describe('groupSources', () => {
  it('is the plain list when no web page is among the sources', () => {
    expect(groupSources([note]).grouped).toBe(false);
  });

  it('splits notes from pages, keeping the one number sequence', () => {
    const g = groupSources([note, page(2), page(3)]);
    expect(g.grouped).toBe(true);
    expect(g.notes.map((s) => s.n)).toEqual([1]);
    expect(g.web.map((s) => s.n)).toEqual([2, 3]);
  });

  it('groups pages alone when no note matched', () => {
    const g = groupSources([page(1)]);
    expect(g.grouped).toBe(true);
    expect(g.notes).toEqual([]);
  });
});

describe('webUrl', () => {
  it('links only http and https', () => {
    expect(webUrl(page(1))).toBe('https://b.org/x');
    expect(webUrl(page(1, 'javascript:alert(1)'))).toBeNull();
    expect(webUrl(page(1, 'data:text/html,x'))).toBeNull();
  });

  it('opens a page in a new tab without this page, and nothing for an unsafe address', () => {
    const open = vi.fn();
    vi.stubGlobal('window', { open });
    openWeb(page(1, 'javascript:alert(1)'));
    expect(open).not.toHaveBeenCalled();
    openWeb(page(1));
    expect(open).toHaveBeenCalledWith('https://b.org/x', '_blank', 'noopener,noreferrer');
  });
});

describe('sourcesToList', () => {
  const two: AnySource = { ...note, n: 2, title: 'Two' };
  const all = [note, two, page(3)];
  it('lists every source for Ask', () => {
    expect(sourcesToList({ mode: 'ask', answer: 'x', sources: all })).toHaveLength(3);
  });
  it('lists only the cited notes for Research, with the pages and the same numbers', () => {
    const list = sourcesToList({ mode: 'research', answer: 'Yes [2, 9].', sources: all });
    expect(list.map((s) => s.n)).toEqual([2, 3]);
    expect(groupSources(list).grouped).toBe(true);
  });
  it('hides the Notes group when no note is cited and the list when nothing remains', () => {
    const none = sourcesToList({ mode: 'research', answer: 'No marks', sources: all });
    expect(groupSources(none).notes).toEqual([]);
    expect(groupSources(none).web).toHaveLength(1);
    expect(sourcesToList({ mode: 'research', answer: 'x', sources: [note] })).toEqual([]);
  });
  it('is the plain list when only notes are cited and no page was read', () => {
    const list = sourcesToList({ mode: 'research', answer: 'a [1]', sources: [note, two] });
    expect(list.map((s) => s.n)).toEqual([1]);
    expect(groupSources(list).grouped).toBe(false);
  });
});
