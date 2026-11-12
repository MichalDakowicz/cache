import { getClient } from '../auth';
import { check } from '../request';
import { firstAnswerLine } from './format';
import type {
  AskThink,
  Chat,
  ChatSummary,
  ContextK,
  NewChat,
  Source,
  Turn,
  TurnInput,
} from './types';

interface TurnRow {
  id: string;
  position: number;
  question: string;
  answer: string;
  sources: Source[] | null;
  state: Turn['state'];
  from_notes: boolean;
  model: string | null;
  created_at: string;
}

interface ChatRow {
  id: string;
  title: string;
  model: string | null;
  context_k: number | null;
  think: AskThink | null;
  created_at: string;
  updated_at: string;
}

const TURN_COLUMNS =
  'id, position, question, answer, sources, state, from_notes, model, created_at';
const CHAT_COLUMNS = 'id, title, model, context_k, think, created_at, updated_at';

const toTurn = (r: TurnRow): Turn => ({
  id: r.id,
  position: r.position,
  question: r.question,
  answer: r.answer,
  sources: r.sources ?? [],
  state: r.state,
  fromNotes: r.from_notes,
  model: r.model,
  createdAt: r.created_at,
});

const toChat = (r: ChatRow, turns: Turn[]): Chat => ({
  id: r.id,
  title: r.title,
  model: r.model,
  contextK: r.context_k as ContextK | null,
  think: r.think,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
  turns,
});

type SummaryRow = Pick<ChatRow, 'id' | 'title' | 'updated_at'> & {
  ai_turns: { answer: string }[] | null;
};

const toSummary = (r: SummaryRow): ChatSummary => ({
  id: r.id,
  title: r.title,
  updatedAt: r.updated_at,
  firstAnswerLine: firstAnswerLine(r.ai_turns?.[0]?.answer ?? ''),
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
  const rows = check(await summaries().limit(limit)) as unknown as SummaryRow[];
  return rows.map(toSummary);
}

/** Chats whose title contains the text (case-insensitive); % and _ are taken literally. */
export async function searchChats(q: string, limit = 5): Promise<ChatSummary[]> {
  const rows = check(await summaries(q).limit(limit)) as unknown as SummaryRow[];
  return rows.map(toSummary);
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
      })
      .select(CHAT_COLUMNS)
      .single(),
  ) as ChatRow;
  return toChat(row, []);
}

export async function renameChat(id: string, title: string): Promise<void> {
  check(await getClient().from('ai_chats').update({ title }).eq('id', id));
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
        },
        { onConflict: 'chat_id,position' },
      )
      .select(TURN_COLUMNS)
      .single(),
  ) as TurnRow;
  return toTurn(row);
}
