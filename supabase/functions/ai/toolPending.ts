// The approvals a paused tool run waits on, over a service-role client that comes in as `PendingDb`
// (toolStore.ts supplies the real one), so this file has no runtime imports and vitest can load it.
import type { Scope } from './askRequest.ts';
import type { PendingStore } from './toolTypes.ts';

type Result<T> = { data: T | null; error: { code?: string } | null };
type Row = { server_id: string; server: string; tool: string; arguments: unknown; state: unknown };
type Filter = PromiseLike<Result<Row[]>> & {
  eq(column: string, value: unknown): Filter;
  or(filters: string): Filter;
  select(columns: string): Filter;
};
/** The part of the supabase client this store uses. */
export type PendingDb = {
  from(table: 'ai_tool_pending'): {
    delete(): Filter;
    insert(row: Record<string, unknown>): {
      select(columns: string): { single(): PromiseLike<Result<{ id: string }>> };
    };
  };
};

/**
 * The approval of one turn of one chat. Only a decision on the call saved here can run: `consume`
 * takes the row by its id and the chat in one delete, so it cannot be replayed or used from another chat.
 * The run's scope is saved with it (state.scope, whatever the mode); a request that names a workspace
 * or folder only takes a run saved with that same workspace and folder (a run over all of them is
 * another scope). Rows saved before state.scope existed are read through their research resume.
 * A request that names none takes the run and keeps its scope.
 */
export const pendingStoreOn = (
  db: () => PendingDb,
  chat: string,
  position: number,
  fail: (log: string | null) => Error,
  scope: Scope = {},
): PendingStore => ({
  async save(row) {
    const table = db().from('ai_tool_pending');
    // One approval waits per turn: saving again replaces it. Other turns' rows are left alone.
    const gone = await table.delete().eq('chat_id', chat).eq('position', position);
    if (gone.error) throw fail(gone.error.code ?? null);
    const res = await table
      .insert({
        chat_id: chat,
        position,
        server_id: row.serverId,
        server: row.server,
        tool: row.tool,
        arguments: row.args,
        state: {
          ...(row.state as Record<string, unknown>),
          scope: named(scope) ? pick(scope) : savedScope(row.state),
        },
      })
      .select('id')
      .single();
    if (res.error || !res.data) throw fail(res.error?.code ?? null);
    return res.data.id;
  },
  async consume(id) {
    const mine = db().from('ai_tool_pending').delete().eq('id', id).eq('chat_id', chat);
    const scoped = named(scope) ? mine.or(scopeFilter(scope)) : mine;
    const res = await scoped.select('server_id, server, tool, arguments, state');
    if (res.error) throw fail(res.error.code ?? null);
    const row = res.data?.[0];
    return row
      ? { serverId: row.server_id, server: row.server, tool: row.tool, args: row.arguments, state: row.state }
      : null;
  },
});

/** Only the scope's ids (the request passes itself as its scope). */
const pick = (s: Scope): Scope => ({
  ...(s.workspace ? { workspace: s.workspace } : {}),
  ...(s.folder ? { folder: s.folder } : {}),
});

const named = (s: Scope) => Boolean(s.workspace || s.folder);

/** The PostgREST `or` for a run saved with exactly this scope, in state.scope or (older rows) state.resume. */
export function scopeFilter(scope: Scope): string {
  const tuple = (at: string) =>
    (['workspace', 'folder'] as const)
      .map((k) => (scope[k] ? `${at}->>${k}.eq.${scope[k]}` : `${at}->>${k}.is.null`))
      .join(',');
  return `and(${tuple('state->scope')}),and(state->scope.is.null,${tuple('state->resume')})`;
}

/** The scope a consumed run was saved with, if any (older rows: their research resume's). */
function savedScope(state: unknown): Scope {
  const st = state as { scope?: unknown; resume?: unknown } | null;
  const s = st?.scope ?? st?.resume;
  if (typeof s !== 'object' || s === null) return {};
  const { workspace, folder } = s as Record<string, unknown>;
  return pick({
    ...(typeof workspace === 'string' ? { workspace } : {}),
    ...(typeof folder === 'string' ? { folder } : {}),
  });
}
