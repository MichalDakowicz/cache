import { describe, expect, it, vi } from 'vitest';
import type { Base, TextDraft } from '@cache/core';
import { createDocSaver, type DocDraftStore, type DocSaveDeps } from './docSaveSteps';

function setup(
  options: { id?: string | null; initialBody?: string; drafts?: Map<string, TextDraft> } = {},
) {
  const { id = null, initialBody = '# ', drafts = new Map<string, TextDraft>() } = options;
  const writes: string[] = [];
  let release: (() => void) | undefined;
  let blocked = false;
  let failCreate = false;
  const place = { workspace_id: 'workspace-a' };
  const store: DocDraftStore = {
    readDoc: vi.fn((docId: string) => drafts.get(docId) ?? null),
    writeDoc: vi.fn((docId: string, body: string, base: Base | null) => {
      drafts.set(docId, { body, base });
    }),
    clearDoc: vi.fn((docId: string) => {
      drafts.delete(docId);
    }),
    readNew: vi.fn(() => drafts.get('new') ?? null),
    writeNew: vi.fn((body: string) => {
      drafts.set('new', { body, base: null });
    }),
    clearNew: vi.fn(() => {
      drafts.delete('new');
    }),
  };
  const deps: DocSaveDeps = {
    drafts: store,
    create: vi.fn(async (body) => {
      writes.push(`create:${place.workspace_id}:${body}`);
      if (blocked)
        await new Promise<void>((resolve) => {
          release = resolve;
        });
      if (failCreate) throw new Error('offline');
      return 'doc-1';
    }),
    update: vi.fn(async (docId, body) => {
      writes.push(`update:${docId}:${body}`);
      if (blocked)
        await new Promise<void>((resolve) => {
          release = resolve;
        });
    }),
    settle: (docId, body) => {
      if (drafts.get(docId)?.body === body) drafts.delete(docId);
    },
    created: vi.fn(),
    error: vi.fn(),
    idle: vi.fn(),
  };
  const saver = createDocSaver(id, initialBody, null, deps);
  return {
    saver,
    deps,
    store,
    drafts,
    writes,
    block: () => {
      blocked = true;
    },
    release: () => {
      blocked = false;
      release?.();
    },
    setFailCreate: (next: boolean) => {
      failCreate = next;
    },
  };
}

describe('doc save lifecycle', () => {
  it('restores a stored new-doc draft at blank open and clears it after create', async () => {
    const drafts = new Map<string, TextDraft>([['new', { body: '# Restored', base: null }]]);
    const { saver, writes, deps } = setup({ drafts });
    expect(saver.start).toBe('# Restored');
    expect(saver.body()).toBe('# Restored');
    await saver.open();
    await saver.flush();
    expect(writes).toEqual(['create:workspace-a:# Restored']);
    expect(deps.created).toHaveBeenCalledWith('doc-1');
    expect(drafts.has('new')).toBe(false);
    expect(drafts.has('doc-1')).toBe(false);
    saver.dispose();
  });

  it('capture start ignores and keeps a stored new-doc draft and creates immediately on open', async () => {
    const drafts = new Map<string, TextDraft>([['new', { body: '# Leftover', base: null }]]);
    const { saver, store, writes, deps } = setup({
      initialBody: '# Roadmap\nFirst line',
      drafts,
    });
    expect(saver.start).toBe('# Roadmap\nFirst line');
    expect(store.readNew).not.toHaveBeenCalled();
    expect(store.writeNew).not.toHaveBeenCalled();
    expect(store.clearNew).not.toHaveBeenCalled();

    await saver.open();
    expect(writes).toEqual(['create:workspace-a:# Roadmap\nFirst line']);
    expect(deps.created).toHaveBeenCalledWith('doc-1');
    expect(drafts.get('new')?.body).toBe('# Leftover');

    saver.change('# Roadmap\nSecond line');
    expect(drafts.get('doc-1')?.body).toBe('# Roadmap\nSecond line');
    expect(drafts.get('new')?.body).toBe('# Leftover');
    expect(store.writeNew).not.toHaveBeenCalled();
    expect(store.clearNew).not.toHaveBeenCalled();
    saver.dispose();

    const nextBlank = setup({ drafts });
    expect(nextBlank.saver.start).toBe('# Leftover');
    nextBlank.saver.dispose();
  });

  it('clears the new-doc draft when a blank doc is emptied and skips creating it', async () => {
    const { saver, drafts, writes } = setup();
    saver.change('# Draft');
    expect(drafts.get('new')?.body).toBe('# Draft');
    saver.change('# ');
    expect(drafts.has('new')).toBe(false);
    await saver.flush();
    expect(writes).toEqual([]);
    expect(drafts.has('new')).toBe(false);
    saver.dispose();
  });

  it('clears the new-doc key after in-flight create regardless of stored text and keeps newest text in doc key', async () => {
    const { saver, drafts, block, release } = setup();
    block();
    saver.change('# First');
    expect(drafts.get('new')?.body).toBe('# First');
    const creating = saver.flush();
    await Promise.resolve();
    saver.change('# Later');
    drafts.set('new', { body: '# Different', base: null });
    release();
    await creating;
    expect(drafts.has('new')).toBe(false);
    expect(drafts.get('doc-1')?.body).toBe('# Later');

    block();
    const updating = saver.flush();
    await Promise.resolve();
    expect(drafts.get('doc-1')?.body).toBe('# Later');
    release();
    await updating;
    expect(drafts.has('doc-1')).toBe(false);
    saver.dispose();
  });

  it('keeps the new-doc draft on a failed create and clears it once a later create succeeds', async () => {
    const { saver, drafts, deps, setFailCreate } = setup();
    setFailCreate(true);
    saver.change('# Important');
    expect(drafts.get('new')?.body).toBe('# Important');
    await saver.flush();
    expect(deps.error).toHaveBeenCalledTimes(1);
    expect(deps.created).not.toHaveBeenCalled();
    expect(drafts.get('new')?.body).toBe('# Important');

    setFailCreate(false);
    await saver.flush();
    expect(deps.created).toHaveBeenCalledWith('doc-1');
    expect(drafts.has('new')).toBe(false);
    expect(drafts.has('doc-1')).toBe(false);
    saver.dispose();
  });

  it('creates in the captured workspace, updates the created id, and rebases only when stored matches and idle', async () => {
    const { saver, writes, deps } = setup();
    const base = { body: '# First', updatedAt: '2026-01-01' } as Base;
    saver.change('# First');
    saver.rebaseStored('# First', base);
    expect(saver.base()).toBeNull();
    await saver.flush();
    saver.rebaseStored('# Other', base);
    expect(saver.base()).toBeNull();
    saver.rebaseStored('# First', base);
    expect(saver.base()).toEqual(base);
    saver.change('# Next');
    await saver.flush();
    expect(writes).toEqual(['create:workspace-a:# First', 'update:doc-1:# Next']);
    expect(deps.update).toHaveBeenCalledWith('doc-1', '# Next', base);
    saver.dispose();
  });
});
