import { createClient } from 'npm:@supabase/supabase-js@2.45.4';
import { serverError, type Ctx } from './ctx.ts';
import type { PendingStore } from './toolLoop.ts';

/** The service-role client, used for ai_tool_pending only and made when a run first needs it. */
function serviceDb() {
  const url = Deno.env.get('SUPABASE_URL') ?? '';
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  if (url === '' || key === '') throw serverError('service_key');
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

type Row = { server_id: string; server: string; tool: string; arguments: unknown; state: unknown };

/** The turn a new question would be: after the last saved one. */
async function nextPosition(ctx: Ctx, chat: string): Promise<number> {
  const res = await ctx.db
    .from('ai_turns')
    .select('position')
    .eq('chat_id', chat)
    .order('position', { ascending: false })
    .limit(1);
  if (res.error) throw serverError(res.error.code ?? null);
  const last = (res.data as { position: number }[] | null)?.[0]?.position;
  return last === undefined ? 0 : last + 1;
}

/** Saved approvals of one chat. Only a decision on the call saved here can run (see consume). */
export const pendingStore = (ctx: Ctx, chat: string, position: number | null): PendingStore => ({
  async save(row) {
    const db = serviceDb();
    // One run waits per chat: a new one replaces what was left (a follow-up counts as Deny).
    const gone = await db.from('ai_tool_pending').delete().eq('chat_id', chat);
    if (gone.error) throw serverError(gone.error.code ?? null);
    const at = position ?? (await nextPosition(ctx, chat));
    const res = await db
      .from('ai_tool_pending')
      .insert({
        chat_id: chat,
        position: at,
        server_id: row.serverId,
        server: row.server,
        tool: row.tool,
        arguments: row.args,
        state: row.state,
      })
      .select('id')
      .single();
    if (res.error) throw serverError(res.error.code ?? null);
    return (res.data as { id: string }).id;
  },
  async consume(id) {
    const res = await serviceDb()
      .from('ai_tool_pending')
      .delete()
      .eq('id', id)
      .eq('chat_id', chat)
      .select('server_id, server, tool, arguments, state');
    if (res.error) throw serverError(res.error.code ?? null);
    const row = (res.data as Row[] | null)?.[0];
    return row
      ? { serverId: row.server_id, server: row.server, tool: row.tool, args: row.arguments, state: row.state }
      : null;
  },
});
