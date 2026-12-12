import { describe, expect, it, vi } from 'vitest';
import type { Base } from '@cache/core';
import { createDocSaver, type DocSaveDeps } from './docSaveSteps';

function setup() {
  const drafts = new Map<string, string>();
  const writes: string[] = [];
  let release: (() => void) | undefined;
  let blocked = false;
  const place = { workspace_id: 'workspace-a' };
  const deps: DocSaveDeps = {
    create: vi.fn(async (body) => {
      writes.push(`create:${place.workspace_id}:${body}`);
      if (blocked)
        await new Promise<void>((resolve) => {
          release = resolve;
        });
      return 'doc-1';
    }),
    update: vi.fn(async (id, body) => {
      writes.push(`update:${id}:${body}`);
      if (blocked)
        await new Promise<void>((resolve) => {
          release = resolve;
        });
    }),
    writeDraft: (id, body) => {
      drafts.set(id ?? 'new', body);
    },
    migrateDraft: (id, body) => {
      drafts.set(id, body);
      drafts.delete('new');
    },
    settle: (id, body) => {
      if (drafts.get(id) === body) drafts.delete(id);
    },
    created: vi.fn(),
    error: vi.fn(),
    idle: vi.fn(),
  };
  const saver = createDocSaver(null, '# ', null, deps);
  return {
    saver,
    deps,
    drafts,
    writes,
    block: () => {
      blocked = true;
    },
    release: () => {
      blocked = false;
      release?.();
    },
  };
}

describe('doc save lifecycle', () => {
  it('skips an empty doc, creates in the captured workspace, then updates the created id', async () => {
    const { saver, writes, deps } = setup();
    saver.change('# ');
    await saver.flush();
    expect(writes).toEqual([]);
    saver.change('# First');
    await saver.flush();
    saver.change('# Second');
    await saver.flush();
    expect(writes).toEqual(['create:workspace-a:# First', 'update:doc-1:# Second']);
    expect(deps.created).toHaveBeenCalledWith('doc-1');
    saver.dispose();
  });

  it('keeps new text through creation and clears a doc draft only after its write settles', async () => {
    const { saver, drafts, block, release } = setup();
    block();
    saver.change('# First');
    expect(drafts.get('new')).toBe('# First');
    const creating = saver.flush();
    await Promise.resolve();
    saver.change('# Later');
    release();
    await creating;
    expect(drafts.has('new')).toBe(false);
    expect(drafts.get('doc-1')).toBe('# Later');
    block();
    const updating = saver.flush();
    await Promise.resolve();
    expect(drafts.get('doc-1')).toBe('# Later');
    release();
    await updating;
    expect(drafts.has('doc-1')).toBe(false);
    saver.dispose();
  });

  it('flushes pending text on leaving and rebases only when the stored text matches and idle', async () => {
    const { saver, deps } = setup();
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
    expect(deps.update).toHaveBeenCalledWith('doc-1', '# Next', base);
    saver.dispose();
  });
});
