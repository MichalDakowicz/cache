import { describe, expect, it } from 'vitest';
import { pendingStoreOn, type PendingDb } from '../../../supabase/functions/ai/toolPending';

type Row = Record<string, unknown>;

/** An in-memory stand-in for the part of the supabase client the store uses. */
function fakeDb(failInsert = false) {
  const table: Row[] = [];
  let ids = 0;
  const filter = () => {
    const eqs: [string, unknown][] = [];
    let ors: string[] | null = null;
    let wantRows = false;
    // only the filters consume uses: state->resume->>key is null, or equals a value, or and() of those
    const scopeOf = (r: Row, k: string) =>
      (r.state as { resume?: Record<string, string> | null }).resume?.[k] ?? null;
    const holds = (r: Row, c: string) => {
      const [, k, eq] = /^state->resume->>(\w+)\.(?:is\.null|eq\.(.+))$/.exec(c)!;
      return scopeOf(r, k!) === (eq ?? null);
    };
    const orHolds = (r: Row) =>
      ors === null ||
      ors.some((c) =>
        c.startsWith('and(')
          ? c
              .slice(4, -1)
              .split(',')
              .every((x) => holds(r, x))
          : holds(r, c),
      );
    const f = {
      eq(c: string, v: unknown) {
        eqs.push([c, v]);
        return f;
      },
      or(s: string) {
        ors = s.match(/and\([^)]*\)|[^,]+/g);
        return f;
      },
      select() {
        wantRows = true;
        return f;
      },
      then(ok: (r: { data: Row[] | null; error: null }) => unknown) {
        const hit = table.filter((r) => eqs.every(([c, v]) => r[c] === v) && orHolds(r));
        for (const r of hit) table.splice(table.indexOf(r), 1);
        return Promise.resolve({ data: wantRows ? hit : null, error: null }).then(ok);
      },
    };
    return f;
  };
  const db = {
    from: () => ({
      delete: filter,
      insert: (row: Row) => ({
        select: () => ({
          single: async () => {
            if (failInsert) return { data: null, error: { code: '23505' } };
            const id = `id${++ids}`;
            table.push({ id, ...row });
            return { data: { id }, error: null };
          },
        }),
      }),
    }),
  };
  return { table, db: () => db as unknown as PendingDb };
}
const fail = (log: string | null) => new Error(log ?? 'x');
const row = (tool: string) => ({
  serverId: 's',
  server: 'home',
  tool,
  args: { a: 1 },
  state: { k: tool },
});

describe('the approval store', () => {
  it('saves a row and replaces only the one of its own turn', async () => {
    const f = fakeDb();
    await pendingStoreOn(f.db, 'chat1', 0, fail).save(row('old'));
    await pendingStoreOn(f.db, 'chat1', 1, fail).save(row('other-turn'));
    await pendingStoreOn(f.db, 'chat2', 1, fail).save(row('other-chat'));
    await pendingStoreOn(f.db, 'chat1', 1, fail).save(row('new'));
    expect(f.table.map((r) => [r.chat_id, r.position, r.tool])).toEqual([
      ['chat1', 0, 'old'],
      ['chat2', 1, 'other-chat'],
      ['chat1', 1, 'new'],
    ]);
  });

  it('consumes by id inside its own chat, once', async () => {
    const f = fakeDb();
    const store = pendingStoreOn(f.db, 'chat1', 0, fail);
    const id = await store.save(row('write'));
    const other = await pendingStoreOn(f.db, 'chat2', 0, fail).save(row('x'));
    expect(await pendingStoreOn(f.db, 'chat2', 0, fail).consume(id)).toBeNull();
    expect(await store.consume(other)).toBeNull();
    expect(f.table).toHaveLength(2);
    expect(await store.consume(id)).toEqual({
      serverId: 's',
      server: 'home',
      tool: 'write',
      args: { a: 1 },
      state: { k: 'write' },
    });
    expect(await store.consume(id)).toBeNull();
  });

  it('with a workspace, leaves a run saved in another workspace where it is', async () => {
    const f = fakeDb();
    const saved = (workspace?: string) => ({
      ...row('w'),
      state: { resume: workspace ? { workspace } : null },
    });
    const there = await pendingStoreOn(f.db, 'c', 0, fail).save(saved('w1'));
    expect(await pendingStoreOn(f.db, 'c', 0, fail, { workspace: 'w2' }).consume(there)).toBeNull();
    expect(f.table).toHaveLength(1);
    expect(
      await pendingStoreOn(f.db, 'c', 0, fail, { workspace: 'w1' }).consume(there),
    ).not.toBeNull();
    const unscoped = await pendingStoreOn(f.db, 'c', 1, fail).save(saved());
    expect(
      await pendingStoreOn(f.db, 'c', 1, fail, { workspace: 'w2' }).consume(unscoped),
    ).not.toBeNull();
  });

  it('with a folder, leaves a run saved in another folder or workspace where it is', async () => {
    const f = fakeDb();
    const saved = (resume: Record<string, string> | null) => ({ ...row('f'), state: { resume } });
    const store = (scope: { workspace?: string; folder?: string }) =>
      pendingStoreOn(f.db, 'c', 0, fail, scope);
    const there = await store({}).save(saved({ workspace: 'w1', folder: 'f1' }));
    expect(await store({ folder: 'f2' }).consume(there)).toBeNull();
    expect(await store({ workspace: 'w2', folder: 'f1' }).consume(there)).toBeNull();
    expect(f.table).toHaveLength(1);
    expect(await store({ workspace: 'w1', folder: 'f1' }).consume(there)).not.toBeNull();
    const inWorkspace = await store({}).save(saved({ workspace: 'w1' }));
    expect(await store({ workspace: 'w1', folder: 'f1' }).consume(inWorkspace)).not.toBeNull();
    const inFolder = await store({}).save(saved({ folder: 'f1' }));
    expect(await store({ folder: 'f1' }).consume(inFolder)).not.toBeNull();
  });

  it('throws through the given error when the insert fails', async () => {
    const f = fakeDb(true);
    await expect(pendingStoreOn(f.db, 'c', 0, fail).save(row('w'))).rejects.toThrow('23505');
  });
});
