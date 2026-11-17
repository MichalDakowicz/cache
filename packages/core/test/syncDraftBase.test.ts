import { describe, expect, it } from 'vitest';
import { harnessWithNote } from './syncFake';

/** The base `draftStart` (phone) hands a draft that never learned its version. */
const UNKNOWN_BASE = { updatedAt: '1970-01-01T00:00:00.000Z', body: '' };

const server = (s: Awaited<ReturnType<typeof harnessWithNote>>) =>
  s.server.get('notes', 'n1')?.body;

describe('a note draft sent again after the app was killed', () => {
  it('of unknown version parks as a conflict and never overwrites the server text', async () => {
    const s = await harnessWithNote('A');
    await s.engine.update('notes', 'n1', { body: 'B' }, { base: UNKNOWN_BASE });
    await s.engine.syncNow();
    expect(server(s)).toBe('A');
    expect(await s.engine.conflicts()).toHaveLength(1);
  });

  it('typed on the stored version is pushed', async () => {
    const s = await harnessWithNote('A');
    const base = (await s.engine.row('notes', 'n1'))?.base;
    if (!base) throw new Error('no base');
    await s.engine.update('notes', 'n1', { body: 'B' }, { base });
    await s.engine.syncNow();
    expect(server(s)).toBe('B');
    expect(await s.engine.conflicts()).toEqual([]);
  });

  it('typed on an older version never silently overwrites the newer server text', async () => {
    const s = await harnessWithNote('A');
    const base = { updatedAt: '2026-11-11T09:00:00.000000+00:00', body: 'A0' };
    await s.engine.update('notes', 'n1', { body: 'A0 more' }, { base });
    await s.engine.syncNow();
    const conflicts = await s.engine.conflicts();
    const body = server(s);
    expect(conflicts.length > 0 ? body === 'A' : body !== 'A0 more').toBe(true);
  });
});
