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
    // plain columns, and the json paths consume uses: state->(scope|resume)[->>key]
    const valueAt = (r: Row, c: string): unknown => {
      const m = /^state->(\w+)(?:->>(\w+))?$/.exec(c);
      if (!m) return r[c];
      const at =
        (r.state as Record<string, Record<string, unknown> | null | undefined>)[m[1]!] ?? null;
      return m[2] === undefined ? at : (at?.[m[2]] ?? null);
    };
    // one condition of an `or`: column.eq.value or column.is.null
    const holds = (r: Row, c: string) => {
      const [, col, eq] = /^(.+?)\.(?:is\.null|eq\.(.+))$/.exec(c)!;
      return valueAt(r, col!) === (eq ?? null);
    };
    const orHolds = (r: Row) =>
      ors === null ||
      ors.some((g) =>
        g
          .slice(4, -1)
          .split(',')
          .every((c) => holds(r, c)),
      );
    const f = {
      eq(c: string, v: unknown) {
        eqs.push([c, v]);
        return f;
      },
      or(s: string) {
        ors = s.match(/and\([^)]*\)/g);
        return f;
      },
      select() {
        wantRows = true;
        return f;
      },
      then(ok: (r: { data: Row[] | null; error: null }) => unknown) {
        const hit = table.filter((r) => eqs.every(([c, v]) => valueAt(r, c) === v) && orHolds(r));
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
      state: { k: 'write', scope: {} },
    });
    expect(await store.consume(id)).toBeNull();
  });

  it('only hands a run to a request in the scope it was saved with', async () => {
    const f = fakeDb();
    const store = (scope: { workspace?: string; folder?: string }, position = 0) =>
      pendingStoreOn(f.db, 'c', position, fail, scope);
    // an Ask run in folder f1 (no research resume) still carries its scope
    const there = await store({ workspace: 'w1', folder: 'f1' }).save(row('w'));
    expect(f.table[0]!.state).toEqual({ k: 'w', scope: { workspace: 'w1', folder: 'f1' } });
    // the whole pair must match: another folder, another workspace, or the workspace alone
    expect(await store({ folder: 'f2' }).consume(there)).toBeNull();
    expect(await store({ workspace: 'w1' }).consume(there)).toBeNull();
    expect(await store({ folder: 'f1' }).consume(there)).toBeNull();
    expect(f.table).toHaveLength(1);
    expect(await store({ workspace: 'w1', folder: 'f1' }).consume(there)).not.toBeNull();
    // a run over everything is another scope than any one workspace or folder
    const all = await store({}, 1).save(row('a'));
    expect(await store({ workspace: 'w1' }, 1).consume(all)).toBeNull();
    expect(await store({ folder: 'f1' }, 1).consume(all)).toBeNull();
    // a request naming none takes it, and saving it again keeps the scope it had
    const kept = await store({}, 2).save({
      ...row('k'),
      state: { k: 'k', scope: { folder: 'f1' } },
    });
    expect(f.table.find((r) => r.id === kept)!.state).toMatchObject({ scope: { folder: 'f1' } });
    expect(await store({}, 2).consume(kept)).not.toBeNull();
  });

  it('reads a row saved before state.scope through its research resume', async () => {
    const f = fakeDb();
    f.table.push({ id: 'old', chat_id: 'c', position: 0, state: { resume: { workspace: 'w1' } } });
    const store = (scope: { workspace?: string; folder?: string }) =>
      pendingStoreOn(f.db, 'c', 0, fail, scope);
    expect(await store({ workspace: 'w2' }).consume('old')).toBeNull();
    expect(await store({ workspace: 'w1', folder: 'f1' }).consume('old')).toBeNull();
    expect(await store({ workspace: 'w1' }).consume('old')).not.toBeNull();
  });

  it('throws through the given error when the insert fails', async () => {
    const f = fakeDb(true);
    await expect(pendingStoreOn(f.db, 'c', 0, fail).save(row('w'))).rejects.toThrow('23505');
  });
});
