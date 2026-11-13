import { getClient } from '../auth';
import { check } from '../request';
import { openJson, sealJson, type SecretSession } from '../secrets/session';
import { toApiError, type Thrown } from './error';

export interface McpTool {
  name: string;
  description: string;
  readOnly: boolean;
}

export interface McpServer {
  id: string;
  name: string;
  url: string;
  hasToken: boolean;
  tools: McpTool[];
  overrides: Record<string, 'ask' | 'auto'>;
  /** "On for new chats". */
  onDefault: boolean;
}

interface ServerRow {
  id: string;
  name: string;
  url: string;
  token_nonce: string | null;
  tools: unknown;
  overrides: unknown;
  on_default: boolean;
}

interface SealedRow {
  id: string;
  name: string;
  token_ciphertext: string | null;
  token_nonce: string | null;
}

export interface ProbeResult {
  ok: boolean;
  tools?: McpTool[];
}

const COLUMNS = 'id, name, url, token_nonce, tools, overrides, on_default';
/** The most servers one request may carry. */
const MAX_REQUEST_SERVERS = 8;

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function toTools(value: unknown): McpTool[] {
  if (!Array.isArray(value)) return [];
  const out: McpTool[] = [];
  for (const t of value) {
    if (!isRecord(t) || typeof t.name !== 'string') continue;
    out.push({
      name: t.name,
      description: typeof t.description === 'string' ? t.description : '',
      readOnly: t.readOnly === true,
    });
  }
  return out;
}

function toOverrides(value: unknown): Record<string, 'ask' | 'auto'> {
  const out: Record<string, 'ask' | 'auto'> = {};
  if (!isRecord(value)) return out;
  for (const [tool, mode] of Object.entries(value)) {
    if (mode === 'ask' || mode === 'auto') out[tool] = mode;
  }
  return out;
}

const toServer = (r: ServerRow): McpServer => ({
  id: r.id,
  name: r.name,
  url: r.url,
  hasToken: r.token_nonce !== null,
  tools: toTools(r.tools),
  overrides: toOverrides(r.overrides),
  onDefault: r.on_default,
});

/** Plain `ok: false` for every failure: the caller shows one line, the code stays server-side. */
async function probe(body: Record<string, unknown>): Promise<ProbeResult> {
  try {
    const { data, error } = await getClient().functions.invoke('ai', {
      body: { op: 'mcp_tools', ...body },
    });
    if (error) throw await toApiError(error as Thrown);
    const answer = data as { ok?: unknown; tools?: unknown } | null;
    return answer?.ok === true ? { ok: true, tools: toTools(answer.tools) } : { ok: false };
  } catch {
    return { ok: false };
  }
}

export async function listServers(): Promise<McpServer[]> {
  const rows = check(
    await getClient().from('ai_mcp_servers').select(COLUMNS).order('created_at'),
  ) as unknown as ServerRow[];
  return rows.map(toServer);
}

async function sealedRows(ids: string[]): Promise<SealedRow[]> {
  if (!ids.length) return [];
  return check(
    await getClient()
      .from('ai_mcp_servers')
      .select('id, name, token_ciphertext, token_nonce')
      .in('id', ids),
  ) as unknown as SealedRow[];
}

const openToken = (session: SecretSession, r: SealedRow): Promise<string> =>
  openJson<string>(session, {
    ciphertext: r.token_ciphertext as string,
    nonce: r.token_nonce as string,
  });

/**
 * Probes the address first; only a server that answered is saved. The token is sealed with the
 * vault data key before the insert, so the server row only ever holds ciphertext.
 */
export async function addServer(
  input: { name: string; url: string; token?: string },
  session: SecretSession | null,
): Promise<{ ok: true; server: McpServer } | { ok: false }> {
  const token = input.token?.trim() || undefined;
  if (token && (!session || session.locked)) return { ok: false };
  const found = await probe({ url: input.url, ...(token ? { token } : {}) });
  if (!found.ok) return { ok: false };
  const sealed = token && session ? await sealJson(session, token) : null;
  const row = check(
    await getClient()
      .from('ai_mcp_servers')
      .insert({
        name: input.name,
        url: input.url,
        tools: found.tools ?? [],
        ...(sealed ? { token_ciphertext: sealed.ciphertext, token_nonce: sealed.nonce } : {}),
      })
      .select(COLUMNS)
      .single(),
  ) as unknown as ServerRow;
  return { ok: true, server: toServer(row) };
}

/** Checks the server and refreshes its cached tool list; one with a token needs open secrets. */
export async function probeServer(
  server: McpServer,
  session: SecretSession | null,
): Promise<ProbeResult> {
  let token: string | undefined;
  if (server.hasToken) {
    if (!session || session.locked) return { ok: false };
    const [row] = await sealedRows([server.id]);
    if (!row) return { ok: false };
    try {
      token = await openToken(session, row);
    } catch {
      return { ok: false };
    }
  }
  return probe({ id: server.id, ...(token ? { token } : {}) });
}

export async function setOverride(id: string, tool: string, mode: 'ask' | 'auto'): Promise<void> {
  const current = check(
    await getClient().from('ai_mcp_servers').select('overrides').eq('id', id).single(),
  ) as unknown as { overrides: unknown };
  const overrides = { ...toOverrides(current.overrides), [tool]: mode };
  check(await getClient().from('ai_mcp_servers').update({ overrides }).eq('id', id));
}

export async function setOnDefault(id: string, on: boolean): Promise<void> {
  check(await getClient().from('ai_mcp_servers').update({ on_default: on }).eq('id', id));
}

export async function removeServer(id: string): Promise<void> {
  check(await getClient().from('ai_mcp_servers').delete().eq('id', id));
}

/** The servers switched on in this chat (per chat, like its Web access). */
export async function setChatTools(chatId: string, ids: string[]): Promise<void> {
  check(await getClient().from('ai_chats').update({ tools: ids }).eq('id', chatId));
}

/**
 * What an ask request carries for the servers on in a chat. A server with a token is left out,
 * and named in `skipped`, while secrets are locked. Tokens live only in the returned object.
 */
export async function toolsForRequest(
  ids: string[],
  session: SecretSession | null,
): Promise<{ tools: { id: string; token?: string }[]; skipped: string[] }> {
  const wanted = [...new Set(ids)];
  const rows = new Map((await sealedRows(wanted)).map((r) => [r.id, r]));
  const tools: { id: string; token?: string }[] = [];
  const skipped: string[] = [];
  for (const id of wanted) {
    const row = rows.get(id);
    if (!row || tools.length >= MAX_REQUEST_SERVERS) continue;
    if (row.token_nonce === null) {
      tools.push({ id });
      continue;
    }
    try {
      if (!session || session.locked) throw new Error('locked');
      tools.push({ id, token: await openToken(session, row) });
    } catch {
      skipped.push(row.name);
    }
  }
  return { tools, skipped };
}
