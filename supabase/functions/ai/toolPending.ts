// The approvals a paused tool run waits on, over a service-role client that comes in as `PendingDb`
// (toolStore.ts supplies the real one), so this file has no runtime imports and vitest can load it.
import type { PendingStore } from './toolTypes.ts';

type Result<T> = { data: T | null; error: { code?: string } | null };
type Row = { server_id: string; server: string; tool: string; arguments: unknown; state: unknown };
type Filter = PromiseLike<Result<Row[]>> & {
  eq(column: string, value: unknown): Filter;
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
 */
export const pendingStoreOn = (
  db: () => PendingDb,
  chat: string,
  position: number,
  fail: (log: string | null) => Error,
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
        state: row.state,
      })
      .select('id')
      .single();
    if (res.error || !res.data) throw fail(res.error?.code ?? null);
    return res.data.id;
  },
  async consume(id) {
    const res = await db()
      .from('ai_tool_pending')
      .delete()
      .eq('id', id)
      .eq('chat_id', chat)
      .select('server_id, server, tool, arguments, state');
    if (res.error) throw fail(res.error.code ?? null);
    const row = res.data?.[0];
    return row
      ? { serverId: row.server_id, server: row.server, tool: row.tool, args: row.arguments, state: row.state }
      : null;
  },
});
