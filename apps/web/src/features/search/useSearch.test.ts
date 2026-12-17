// @vitest-environment jsdom
import type { SearchFound } from '@cache/core';
import { createElement, act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const answers = new Map<string | null, SearchFound>();
const asked: (string | null)[] = [];
const folders: (string | null)[] = [];
vi.mock('../sync/useSyncStatus', () => ({ useSyncStatus: () => ({ status: { offline: false } }) }));
vi.mock('./localMeaning', () => ({ searchHereByMeaning: vi.fn(), warmOwnSearch: vi.fn() }));
vi.mock('./hybridSearch', () => ({
  hybridSearch: async (
    _q: string,
    _l: number,
    _s: unknown,
    workspace: string | null,
    folder: string | null,
  ) => {
    asked.push(workspace);
    folders.push(folder);
    return answers.get(workspace) ?? { results: [], offline: false, meaning: true };
  },
}));
vi.mock('@cache/core', async (orig) => ({
  ...(await orig<typeof import('@cache/core')>()),
  searchWithFallback: async (o: { server: () => Promise<SearchFound> }) => o.server(),
}));

import { useSearch, SEARCH_DEBOUNCE_MS } from './useSearch';

const found = (id: string): SearchFound =>
  ({ results: [{ id }], offline: false, meaning: true }) as unknown as SearchFound;

let root: Root;
let shown: SearchFound;
function Probe(p: { workspace: string | null | undefined; folder?: string | null }) {
  shown = useSearch(
    'word',
    true,
    p.workspace === undefined ? undefined : { workspace: p.workspace, folder: p.folder ?? null },
  );
  return null;
}
const show = (workspace: string | null | undefined, folder: string | null = null) =>
  act(() => root.render(createElement(Probe, { workspace, folder })));
const settle = () =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS + 1);
  });

beforeEach(() => {
  vi.useFakeTimers();
  asked.length = 0;
  folders.length = 0;
  answers.clear();
  root = createRoot(document.body.appendChild(document.createElement('div')));
});
afterEach(() => {
  act(() => root.unmount());
  vi.useRealTimers();
});

describe('useSearch scope', () => {
  it('empties the list at once when the scope changes, before the new answer arrives', async () => {
    answers.set(null, found('everywhere'));
    answers.set('main', found('here'));
    show(null);
    await settle();
    expect(shown.results).toHaveLength(1);
    show('main');
    expect(shown.results).toHaveLength(0);
    await settle();
    expect(shown.results).toEqual([{ id: 'here' }]);
  });

  it('searches nothing while "this workspace" is not known yet', async () => {
    show(undefined);
    await settle();
    expect(asked).toEqual([]);
    expect(shown.results).toHaveLength(0);
  });

  it('searches the folder too, and a folder of the same workspace is another scope', async () => {
    answers.set('school', found('whole'));
    show('school');
    await settle();
    expect(shown.results).toEqual([{ id: 'whole' }]);
    show('school', 'maths');
    expect(shown.results).toHaveLength(0);
    await settle();
    expect(asked).toEqual(['school', 'school']);
    expect(folders).toEqual([null, 'maths']);
  });
});
