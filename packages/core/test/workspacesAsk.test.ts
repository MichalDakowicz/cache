import { describe, expect, it } from 'vitest';
import { parseNewRequest as parse } from '../../../supabase/functions/ai/askRequest';
import * as lib from '../../../supabase/functions/ai/lib';

const ID = '3f2b8c1e-5a4d-4e6f-8a9b-0c1d2e3f4a5b';
const ask = (extra: Record<string, unknown>) =>
  parse({ op: 'ask', mode: 'ask', q: 'where', ...extra }, lib);

describe('the workspace scope of an ask', () => {
  it('is left out for all workspaces, so the request is what it was', () => {
    expect(ask({})).not.toHaveProperty('workspace');
    expect(ask({ workspace: null })).not.toHaveProperty('workspace');
  });

  it('keeps one workspace id, lower-cased, for ask, find and research', () => {
    for (const mode of ['ask', 'find', 'research']) {
      expect(ask({ mode, workspace: ID.toUpperCase() })).toMatchObject({ workspace: ID });
    }
  });

  it('refuses anything that is not an id', () => {
    for (const bad of ['main', 5, '', {}, `${ID}x`]) expect(ask({ workspace: bad })).toBeNull();
  });
});

describe('the workspace scope of a search', () => {
  const search = (workspace?: unknown) =>
    lib.parseRequest({ op: 'search', q: 'x', tsq: 'x:*', lim: 5, workspace });

  it('is optional and checked', () => {
    expect(search()).not.toHaveProperty('workspace');
    expect(search(null)).not.toHaveProperty('workspace');
    expect(search(ID)).toMatchObject({ workspace: ID });
    expect(search('nope')).toBeNull();
  });
});
