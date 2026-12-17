import { describe, expect, it, vi } from 'vitest';
import type { Base } from '@cache/core';
import { newDrafts, setup } from './docSaveTestKit';

describe('doc save lifecycle', () => {
  it('edits during an in-flight create land in the doc key and a follow-up update', async () => {
    const { saver, drafts, writes, block, release, createdId } = setup();
    block();
    saver.change('# First');
    const creating = saver.flush();
    await Promise.resolve();
    saver.change('# Later');
    expect(Object.values(newDrafts(drafts))).toEqual(['# Later']);
    release();
    await creating;
    expect(newDrafts(drafts)).toEqual({});
    expect(drafts.get(createdId())?.body).toBe('# Later');

    await saver.flush();
    expect(writes).toEqual(['create:# First', `update:${createdId()}:# Later`]);
    expect(drafts.has(createdId())).toBe(false);
    void saver.leave();
  });

  it('keeps its key on a failed create and clears it once a later create succeeds', async () => {
    const { saver, drafts, deps, setFailCreate, createdId } = setup();
    setFailCreate(true);
    saver.change('# Important');
    await saver.flush();
    expect(deps.error).toHaveBeenCalledTimes(1);
    expect(Object.values(newDrafts(drafts))).toEqual(['# Important']);

    setFailCreate(false);
    await saver.flush();
    expect(deps.created).toHaveBeenCalledTimes(1);
    expect(newDrafts(drafts)).toEqual({});
    expect(drafts.has(createdId())).toBe(false);
    void saver.leave();
  });

  it('updates the created id and rebases only when stored matches and idle', async () => {
    const { saver, writes, deps, createdId } = setup();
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
    expect(writes).toEqual(['create:# First', `update:${createdId()}:# Next`]);
    expect(deps.update).toHaveBeenCalledWith(createdId(), '# Next', base);
    void saver.leave();
  });

  it('a row its own failed create stored is updated on the known base', async () => {
    const rows = new Map<string, string>();
    const { saver, writes, bases, deps, setFailCreate } = setup({ rows });
    setFailCreate(true);
    saver.change('# One');
    await saver.flush();
    // the create got as far as storing the row before it failed
    const rowId = (deps.create as ReturnType<typeof vi.fn>).mock.calls[0]?.[1] as string;
    rows.set(rowId, '# One');
    setFailCreate(false);
    saver.change('# Two');
    await saver.flush();
    expect(writes).toEqual(['create:# One', `update:${rowId}:# Two`]);
    expect(bases).toEqual([null]);
    void saver.leave();
  });
});
