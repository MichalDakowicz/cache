import { describe, expect, it } from 'vitest';
import {
  otherScope,
  parseNewRequest as parse,
  scopeArgs,
} from '../../../supabase/functions/ai/askRequest';
import * as lib from '../../../supabase/functions/ai/lib';

const W = '3f2b8c1e-5a4d-4e6f-8a9b-0c1d2e3f4a5b';
const F1 = '7d1c2b3a-4e5f-4a6b-8c7d-9e0f1a2b3c4d';
const F2 = '8e2d3c4b-5f6a-4b7c-9d8e-0f1a2b3c4d5e';
const ask = (extra: Record<string, unknown>) =>
  parse({ op: 'ask', mode: 'ask', q: 'where', ...extra }, lib);

describe('the folder scope of an ask', () => {
  it('is left out when absent or null', () => {
    expect(ask({})).not.toHaveProperty('folder');
    expect(ask({ folder: null })).not.toHaveProperty('folder');
  });

  it('keeps one folder id, lower-cased, next to the workspace, for every mode', () => {
    for (const mode of ['ask', 'find', 'research']) {
      expect(ask({ mode, workspace: W, folder: F1.toUpperCase() })).toMatchObject({
        workspace: W,
        folder: F1,
      });
    }
  });

  it('refuses anything that is not an id', () => {
    for (const bad of ['maths', 5, '', {}]) expect(ask({ folder: bad })).toBeNull();
  });

  it('is part of a research resume, and a continuation may not name another folder', () => {
    const resume = (scope: Record<string, unknown>) => ({
      model: 'gemma4:e4b',
      contextK: 8,
      think: 'off',
      sources: [],
      history: [],
      context: null,
      ...scope,
    });
    const research = (extra: Record<string, unknown>) => ask({ mode: 'research', ...extra });
    expect(research({ folder: F1, resume: resume({ folder: F1 }) })).toMatchObject({
      folder: F1,
      resume: { folder: F1 },
    });
    expect(research({ folder: F2, resume: resume({ folder: F1 }) })).toBeNull();
    expect(research({ resume: resume({ folder: 'maths' }) })).toBeNull();
    // naming none takes the run's scope; a run over all folders is another scope than one folder
    expect(research({ resume: resume({ folder: F1 }) })).toMatchObject({ folder: F1 });
    expect(research({ folder: F1, resume: resume({}) })).toBeNull();
    expect(research({ workspace: W, resume: resume({}) })).toBeNull();
    expect(research({ workspace: W, resume: resume({ workspace: W, folder: F1 }) })).toBeNull();
  });
});

describe('comparing scopes', () => {
  it('refuses a scope the request names that the run does not share', () => {
    expect(otherScope({ folder: F1 }, { folder: F2 })).toBe(true);
    expect(otherScope({ workspace: W, folder: F1 }, { workspace: W })).toBe(true);
    expect(otherScope({ workspace: W, folder: F1 }, { workspace: W, folder: F1 })).toBe(false);
    expect(otherScope({ folder: F1 }, {})).toBe(false);
    expect(otherScope({}, { folder: F1 })).toBe(true);
    expect(otherScope({ workspace: W }, { workspace: W, folder: F1 })).toBe(true);
    expect(otherScope(null, { folder: F1 })).toBe(false);
  });
});

describe('the folder scope of a search', () => {
  const search = (folder?: unknown) =>
    lib.parseRequest({ op: 'search', q: 'x', tsq: 'x:*', lim: 5, workspace: W, folder });

  it('is optional and checked', () => {
    expect(search()).not.toHaveProperty('folder');
    expect(search(null)).not.toHaveProperty('folder');
    expect(search(F1.toUpperCase())).toMatchObject({ workspace: W, folder: F1 });
    expect(search('nope')).toBeNull();
  });
});

describe('the scope in database calls', () => {
  it('passes only what is named, so old servers see the old arguments', () => {
    expect(scopeArgs({})).toEqual({});
    expect(scopeArgs({ workspace: W })).toEqual({ p_workspace: W });
    expect(scopeArgs({ workspace: W, folder: F1 })).toEqual({ p_workspace: W, p_folder: F1 });
  });
});
