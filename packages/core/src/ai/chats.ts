import { getClient } from '../auth';
import { check } from '../request';
import { firstAnswerLine } from './format';
import type {
  AnySource,
  AskThink,
  Chat,
  ChatSummary,
  ContextK,
  NewChat,
  PendingCall,
  ResearchSteps,
  ToolStep,
  ToolStepState,
  Turn,
  TurnInput,
} from './types';

interface TurnRow {
  id: string;
  position: number;
  question: string;
  answer: string;
  sources: unknown;
  state: Turn['state'];
  from_notes: boolean;
  model: string | null;
  mode: string | null;
  research: unknown;
  tools: unknown;
  created_at: string;
}

interface ChatRow {
  id: string;
  title: string;
  model: string | null;
  context_k: number | null;
  think: AskThink | null;
  web: boolean | null;
  tools: unknown;
  created_at: string;
  updated_at: string;
}

const TURN_COLUMNS =
  'id, position, question, answer, sources, state, from_notes, model, mode, research, tools, created_at';
const CHAT_COLUMNS = 'id, title, model, context_k, think, web, tools, created_at, updated_at';

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** A web source from the database; the UI puts its url in a link, so only http(s) passes. */
function webSource(r: Record<string, unknown>): AnySource | null {
  const { n, url, host, title, snippet } = r;
  if (typeof n !== 'number' || typeof url !== 'string') return null;
  if (typeof host !== 'string' || typeof title !== 'string' || typeof snippet !== 'string')
    return null;
  try {
    const u = new URL(url);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
  } catch {
    return null;
  }
  return { n, kind: 'web', url, host, title, snippet };
}

/** A tool result from the database; it is only ever drawn as text. */
function toolSource(r: Record<string, unknown>): AnySource | null {
  const { n, server, tool, args, summary, text } = r;
  if (typeof n !== 'number' || typeof server !== 'string' || typeof tool !== 'string') return null;
  if (typeof summary !== 'string' || typeof text !== 'string' || !isRecord(args)) return null;
  return { n, kind: 'tool', server, tool, args, summary, text };
}

/** The stored sources; entries that are not what was saved (including unsafe web links) are dropped. */
function toSources(value: unknown): AnySource[] {
  if (!Array.isArray(value)) return [];
  const out: AnySource[] = [];
  for (const r of value) {
    if (!isRecord(r)) continue;
    if (r.kind === 'web') {
      const web = webSource(r);
      if (web) out.push(web);
    } else if (r.kind === 'tool') {
      const tool = toolSource(r);
      if (tool) out.push(tool);
    } else if (r.kind === 'note' || r.kind === 'doc') {
      out.push(r as unknown as AnySource);
    }
  }
  return out;
}

const strings = (v: unknown): string[] | null =>
  Array.isArray(v) && v.every((x) => typeof x === 'string') ? (v as string[]) : null;

const count = (v: unknown): number | null =>
  typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : null;

function toResearch(value: unknown): ResearchSteps | null {
  if (!isRecord(value)) return null;
  const { queries, tried, announced, read, hosts, webOff, searchFailed, reported } = value;
  const q = strings(queries);
  const h = strings(hosts);
  const t = count(tried);
  const r = count(read);
  if (!q || !h || t === null || r === null) return null;
  return {
    queries: q,
    tried: t,
    // turns saved before the announced count was kept: the pages tried, as many as can be announced
    announced: count(announced) ?? Math.min(t, 8),
    read: r,
    reported: reported === true,
    hosts: h,
    webOff: webOff === true,
    searchFailed: searchFailed === true,
  };
}

const TOOL_STATES: readonly ToolStepState[] = [
  'ok',
  'failed',
  'unreachable',
  'denied',
  'skipped',
  'pending',
];

/** The stored tool steps; a step that is not what was saved is dropped, the rest stay in order. */
function toTools(value: unknown): ToolStep[] | null {
  if (!Array.isArray(value)) return null;
  const out: ToolStep[] = [];
  for (const r of value) {
    if (!isRecord(r)) continue;
    const { server, tool, args, state, summary, n, pendingId } = r;
    if (typeof server !== 'string' || typeof tool !== 'string' || !isRecord(args)) continue;
    if (!TOOL_STATES.includes(state as ToolStepState)) continue;
    out.push({
      server,
      tool,
      args,
      state: state as ToolStepState,
      ...(typeof summary === 'string' && { summary }),
      ...(typeof n === 'number' && { n }),
      ...(typeof pendingId === 'string' && { pendingId }),
    });
  }
  return out.length ? out : null;
}

const toTurn = (r: TurnRow): Turn => ({
  id: r.id,
  position: r.position,
  question: r.question,
  answer: r.answer,
  sources: toSources(r.sources),
  state: r.state,
  fromNotes: r.from_notes,
  model: r.model,
  mode: r.mode === 'research' ? 'research' : 'ask',
  research: toResearch(r.research),
  tools: toTools(r.tools),
  createdAt: r.created_at,
});

const toChat = (r: ChatRow, turns: Turn[]): Chat => ({
  id: r.id,
  title: r.title,
  model: r.model,
  contextK: r.context_k as ContextK | null,
  think: r.think,
  web: r.web === true,
  tools: strings(r.tools) ?? [],
  createdAt: r.created_at,
  updatedAt: r.updated_at,
  turns,
});

/** The chats with a tool call waiting for an OK: one query, and no answer counts as none. */
async function waitingChats(): Promise<Set<string>> {
  try {
    const rows = check(await getClient().from('ai_tool_pending').select('chat_id')) as unknown;
    const ids = Array.isArray(rows) ? rows.map((r) => (r as { chat_id?: unknown }).chat_id) : [];
    return new Set(ids.filter((id): id is string => typeof id === 'string'));
  } catch {
    return new Set();
  }
}

type SummaryRow = Pick<ChatRow, 'id' | 'title' | 'updated_at'> & {
  ai_turns: { answer: string }[] | null;
};

const toSummary = (r: SummaryRow, waiting: Set<string>): ChatSummary => ({
  id: r.id,
  title: r.title,
  updatedAt: r.updated_at,
  firstAnswerLine: firstAnswerLine(r.ai_turns?.[0]?.answer ?? ''),
  waiting: waiting.has(r.id),
});

/** One query: the chats, newest first, each with only its first turn's answer. */
function summaries(title?: string) {
  let query = getClient()
    .from('ai_chats')
    .select('id, title, updated_at, ai_turns(answer)')
    .order('updated_at', { ascending: false })
    .order('position', { referencedTable: 'ai_turns', ascending: true })
    .limit(1, { referencedTable: 'ai_turns' });
  if (title !== undefined) query = query.ilike('title', `%${title.replace(/[\\%_*]/g, '\\$&')}%`);
  return query;
}

export async function listChats(limit = 30): Promise<ChatSummary[]> {
  const [result, waiting] = await Promise.all([summaries().limit(limit), waitingChats()]);
  return (check(result) as unknown as SummaryRow[]).map((r) => toSummary(r, waiting));
}

/** Chats whose title contains the text (case-insensitive); % and _ are taken literally. */
export async function searchChats(q: string, limit = 5): Promise<ChatSummary[]> {
  const [result, waiting] = await Promise.all([summaries(q).limit(limit), waitingChats()]);
  return (check(result) as unknown as SummaryRow[]).map((r) => toSummary(r, waiting));
}

/** The chat with its turns in order, or null when it is gone. */
export async function getChat(id: string): Promise<Chat | null> {
  const client = getClient();
  const chat = check(
    await client.from('ai_chats').select(CHAT_COLUMNS).eq('id', id).maybeSingle(),
  ) as ChatRow | null;
  if (!chat) return null;
  const turns = check(
    await client
      .from('ai_turns')
      .select(TURN_COLUMNS)
      .eq('chat_id', id)
      .order('position', { ascending: true }),
  ) as TurnRow[];
  return toChat(chat, turns.map(toTurn));
}

export async function createChat(input: NewChat): Promise<Chat> {
  const row = check(
    await getClient()
      .from('ai_chats')
      .insert({
        title: input.title,
        model: input.model ?? null,
        context_k: input.contextK ?? null,
        think: input.think ?? null,
        web: input.web ?? false,
        tools: input.tools ?? [],
      })
      .select(CHAT_COLUMNS)
      .single(),
  ) as ChatRow;
  return toChat(row, []);
}

export async function renameChat(id: string, title: string): Promise<void> {
  check(await getClient().from('ai_chats').update({ title }).eq('id', id));
}

/** The chat's Web access switch (per chat, not the device default). */
export async function setChatWeb(id: string, web: boolean): Promise<void> {
  check(await getClient().from('ai_chats').update({ web }).eq('id', id));
}

export async function listPending(chatId: string): Promise<PendingCall[]> {
  const rows = check(
    await getClient()
      .from('ai_tool_pending')
      .select('id, position, server, tool, arguments')
      .eq('chat_id', chatId),
  ) as { id: string; position: number; server: string; tool: string; arguments: unknown }[];
  return rows.map((r) => ({
    id: r.id,
    position: r.position,
    server: r.server,
    tool: r.tool,
    args: isRecord(r.arguments) ? r.arguments : {},
  }));
}

/** A follow-up, Try again or Stop counts as Deny: the waiting calls of the chat are dropped. */
export async function dropPending(chatId: string): Promise<void> {
  check(await getClient().from('ai_tool_pending').delete().eq('chat_id', chatId));
}

export async function deleteChat(id: string): Promise<void> {
  check(await getClient().from('ai_chats').delete().eq('id', id));
}

/** Writes the turn at `position`; a second save there (Try again) replaces it in place. */
export async function saveTurn(chatId: string, position: number, turn: TurnInput): Promise<Turn> {
  const row = check(
    await getClient()
      .from('ai_turns')
      .upsert(
        {
          chat_id: chatId,
          position,
          question: turn.question,
          answer: turn.answer,
          sources: turn.sources,
          state: turn.state,
          from_notes: turn.fromNotes,
          model: turn.model,
          mode: turn.mode ?? 'ask',
          research: turn.research ?? null,
          tools: turn.tools ?? null,
        },
        { onConflict: 'chat_id,position' },
      )
      .select(TURN_COLUMNS)
      .single(),
  ) as TurnRow;
  return toTurn(row);
}
