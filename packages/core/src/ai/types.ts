import type { SearchResult } from '../search';

export type ContextK = 4 | 8 | 16 | 32 | 128;

export interface AiSettings {
  chatModel: string;
  contextK: ContextK;
  searchModel: string;
}

export interface AiStatus {
  /** Ollama answered on the server. */
  reachable: boolean;
  /** Where the server reaches Ollama; set on the server, shown read-only. */
  address: string;
  chatModels: { name: string; sizeBytes: number; contextLength: number }[];
  embedModels: { name: string; sizeBytes: number; dims: number }[];
  settings: AiSettings;
  /** Notes and docs that are not trashed. */
  index: { total: number; indexed: number; waiting: number };
}

export interface AiSearchAnswer {
  /** The meaning part answered in time; false: words only. */
  meaning: boolean;
  results: SearchResult[];
}

export type AskMode = 'ask' | 'find';
export type AskThink = 'off' | 'low' | 'high';
export type AskAbout = { kind: 'doc' | 'note'; id: string } | { text: string };

export interface AskHistoryTurn {
  q: string;
  a: string;
}

export interface AskRequest {
  mode: AskMode;
  q: string;
  /** Earlier turns of this chat, at most 6; the caller trims each answer to 8000 chars. */
  history?: AskHistoryTurn[];
  model?: string;
  contextK?: ContextK;
  think?: AskThink;
  about?: AskAbout;
}

export interface Source {
  /** 1-based; the [n] marker in the answer. */
  n: number;
  kind: 'note' | 'doc';
  id: string;
  title: string;
  heading: string;
  snippet: string;
  /** 0-based line of the piece's heading in a doc; null for notes or unknown. */
  line: number | null;
}

export type AskErrorCode = 'ollama_unreachable' | 'model_missing' | 'timeout' | 'server_error';

export type AskEvent =
  | { t: 'searched'; total: number }
  | { t: 'sources'; items: Source[]; meaning: boolean }
  | { t: 'writing'; model: string }
  | { t: 'think'; d: string }
  | { t: 'token'; d: string }
  | { t: 'done' }
  | { t: 'error'; code: AskErrorCode };

export type PullEvent =
  | { t: 'progress'; pct: number }
  | { t: 'done' }
  | { t: 'error'; code: 'not_found' | 'ollama_unreachable' | 'server_error' | 'timeout' };

export interface ChatModelInfo {
  name: string;
  sizeBytes: number;
  contextLength: number | null;
  thinking: boolean;
}

export type TurnState = 'done' | 'stopped' | 'failed';

export interface Turn {
  id: string;
  position: number;
  question: string;
  answer: string;
  sources: Source[];
  state: TurnState;
  /** false: nothing matched, the model answered from general knowledge. */
  fromNotes: boolean;
  model: string | null;
  createdAt: string;
}

export type TurnInput = Omit<Turn, 'id' | 'position' | 'createdAt'>;

export interface ChatSummary {
  id: string;
  title: string;
  updatedAt: string;
  /** First non-empty line of the first answer, markdown and [n] markers stripped. */
  firstAnswerLine: string;
}

export interface Chat {
  id: string;
  title: string;
  model: string | null;
  contextK: ContextK | null;
  think: AskThink | null;
  createdAt: string;
  updatedAt: string;
  turns: Turn[];
}

export interface NewChat {
  title: string;
  model?: string | null;
  contextK?: ContextK | null;
  think?: AskThink | null;
}

/** A question waiting on this device for the server. */
export interface KeptQuestion {
  id: string;
  chatId: string | null;
  q: string;
  mode: AskMode;
  about?: AskAbout;
  createdAt: string;
}

export interface SaveChoice {
  title: boolean;
  answer: boolean;
  markers: boolean;
  sources: boolean;
  as: 'note' | 'doc';
}
