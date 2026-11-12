import type { McpToolsRequest } from './askRequest.ts';
import { HttpError, type Ctx } from './ctx.ts';
import { McpError, type McpClient } from './mcpClient.ts';
import { connectMcp } from './mcp.ts';

type Code = 'unreachable' | 'auth' | 'not_mcp' | 'blocked';
export type McpToolsAnswer =
  | { ok: true; tools: { name: string; description: string; readOnly: boolean }[] }
  | { ok: false; code: Code };

// What ai_mcp_servers.tools may hold (the column allows 64 KB).
const MAX_CACHED = 60_000;

/** Probes a server (before it is saved, or by id to refresh what is saved) and lists its tools. */
export async function opMcpTools(ctx: Ctx, req: McpToolsRequest, signal: AbortSignal): Promise<McpToolsAnswer> {
  let url = req.url;
  if (req.id) {
    const row = await ctx.db.from('ai_mcp_servers').select('url').eq('id', req.id).maybeSingle();
    if (row.error) throw new HttpError(500, 'server_error', row.error.code ?? null);
    if (!row.data) throw new HttpError(404, 'not_found');
    url = (row.data as { url: string }).url;
  }
  if (!url) return { ok: false, code: 'blocked' };
  let client: McpClient | undefined;
  try {
    client = await connectMcp(url, req.token ?? undefined, signal);
    const tools = (await client.listTools(signal)).map((t) => ({
      name: t.name,
      description: t.description,
      readOnly: t.readOnly,
    }));
    if (req.id) {
      const cached: typeof tools = [];
      let size = 2;
      for (const t of tools) {
        size += new TextEncoder().encode(JSON.stringify(t)).length + 1;
        if (size > MAX_CACHED) break;
        cached.push(t);
      }
      await ctx.db.from('ai_mcp_servers').update({ tools: cached }).eq('id', req.id);
    }
    return { ok: true, tools };
  } catch (e) {
    const code = e instanceof McpError && e.code !== 'failed' ? e.code : 'unreachable';
    return { ok: false, code };
  } finally {
    client?.close();
  }
}
