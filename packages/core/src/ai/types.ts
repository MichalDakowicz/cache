import type { SearchResult } from '../search';

export type ContextK = 4 | 8 | 16 | 32 | 128;

export interface AiSettings {
  chatModel: string;
  contextK: ContextK;
  searchModel: string;
  /** The default for new chats: Research may search the web. */
  web: boolean;
}

export interface AiStatus {
  /** Ollama answered on the server. */
  reachable: boolean;
  /** Where the server reaches Ollama; set on the server, shown read-only. */
  address: string;
  chatModels: { name: string; sizeBytes: number; contextLength: number }[];
  embedModels: { name: string; sizeBytes: number; dims: number }[];
  settings: AiSettings;
  /** Absent on an older deploy of the function. */
  web?: {
    /** The server-side default for new chats (same as settings.web). */
    enabled: boolean;
    /** Where the server reaches SearXNG; null when it is not set up. */
    address: string | null;
    /** SearXNG answered its health check. */
    reachable: boolean;
  };
  /** Notes and docs that are not trashed. */
  index: { total: number; indexed: number; waiting: number };
}

export interface AiSearchAnswer {
  /** The meaning part answered in time; false: words only. */
  meaning: boolean;
  results: SearchResult[];
}

export type AskMode = 'ask' | 'find' | 'research';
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
  /** Research only: search the web (default false). */
  web?: boolean;
  /** Research only: set by researchStream to go on writing after a request's time cap. */
  resume?: ResearchResume;
  /** Research only, with resume: the answer text received so far. */
  partial?: string;
}

/** What the server needs to go on writing a cut-off write-up; opaque to the UI. */
export interface ResearchResume {
  model: string;
  contextK: ContextK;
  think: AskThink;
  sources: { n: number; kind: 'note' | 'doc' | 'web'; title: string; host: string; text: string }[];
  history: AskHistoryTurn[];
  context: string | null;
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

/** A web page that was read; the UI puts `url` in a link, so it is always http or https. */
export interface WebSource {
  /** 1-based, after the notes; the [n] marker in the answer. */
  n: number;
  kind: 'web';
  url: string;
  host: string;
  title: string;
  snippet: string;
}

export type AnySource = Source | WebSource;

export type AskErrorCode = 'ollama_unreachable' | 'model_missing' | 'timeout' | 'server_error';

export type AskEvent =
  | { t: 'searched'; total: number }
  | { t: 'sources'; items: Source[]; meaning: boolean }
  | { t: 'query'; q: string }
  | { t: 'searchfail' }
  | { t: 'weboff' }
  | { t: 'reading'; total: number; hosts: string[] }
  | { t: 'web'; items: WebSource[]; tried: number }
  | { t: 'writing'; model: string }
  | { t: 'think'; d: string }
  | { t: 'token'; d: string }
  | { t: 'continue'; resume: ResearchResume }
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

/** What a research turn needs to redraw its steps; never page text. */
export interface ResearchSteps {
  queries: string[];
  /** Pages tried, spare candidates included. */
  tried: number;
  /** Pages the run announced it would read (at most 8); what "read X of N" counts against. */
  announced: number;
  /** Pages read. */
  read: number;
  /** The server reported what the pages came to (a turn that stopped earlier did not). */
  reported: boolean;
  hosts: string[];
  webOff: boolean;
  searchFailed: boolean;
}

export interface Turn {
  id: string;
  position: number;
  question: string;
  answer: string;
  sources: AnySource[];
  state: TurnState;
  /** false: nothing matched, the model answered from general knowledge. */
  fromNotes: boolean;
  model: string | null;
  mode: 'ask' | 'research';
  /** The steps of a research turn; null for Ask. */
  research: ResearchSteps | null;
  createdAt: string;
}

export type TurnInput = Omit<Turn, 'id' | 'position' | 'createdAt' | 'mode' | 'research'> & {
  mode?: Turn['mode'];
  research?: ResearchSteps | null;
};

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
  /** Research may search the web in this chat. */
  web: boolean;
  createdAt: string;
  updatedAt: string;
  turns: Turn[];
}

export interface NewChat {
  title: string;
  model?: string | null;
  contextK?: ContextK | null;
  think?: AskThink | null;
  web?: boolean;
}

/** A question waiting on this device for the server. */
export interface KeptQuestion {
  id: string;
  chatId: string | null;
  q: string;
  mode: AskMode;
  about?: AskAbout;
  /** Research only: the web switch it was asked with, for a question that starts a new chat. */
  web?: boolean;
  createdAt: string;
}

export interface SaveChoice {
  title: boolean;
  answer: boolean;
  markers: boolean;
  sources: boolean;
  as: 'note' | 'doc';
}
