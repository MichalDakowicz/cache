import type { SearchResult } from '../search';
import type { ToolSource, ToolStep } from './toolTypes';

export type { PendingCall, ToolSource, ToolStep, ToolStepState } from './toolTypes';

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
  /** Only this workspace's notes and docs are searched; absent means all of them. */
  workspace?: string;
  /** Only this folder's notes and docs, subfolders included; sent with its workspace. */
  folder?: string;
  /** Research only: search the web (default false). */
  web?: boolean;
  /** Research only: set by researchStream to go on writing after a request's time cap. */
  resume?: ResearchResume;
  /** Research only, with resume: the answer text received so far. */
  partial?: string;
  /** Ask and Research: the chat the tools are on in; required when `tools` is not empty. */
  chat?: string;
  /** With `chat` and tools or an approval: the turn's position, so a stale decision is refused. */
  position?: number;
  /** Ask and Research: the servers on in this chat whose token could be opened (at most 8). */
  tools?: { id: string; token?: string }[];
  /** Continues a paused run: with it the request is only mode, q, chat, approval and tools. */
  approval?: { id: string; allow: boolean };
}

/** What the server needs to go on writing a cut-off write-up; opaque to the UI. */
export interface ResearchResume {
  model: string;
  contextK: ContextK;
  think: AskThink;
  sources: {
    n: number;
    kind: 'note' | 'doc' | 'web' | 'tool';
    title: string;
    host: string;
    text: string;
  }[];
  history: AskHistoryTurn[];
  context: string | null;
  /** The workspace the run searched; the server checks a continuation against it. */
  workspace?: string;
  /** The folder it searched, if any; checked the same way. */
  folder?: string;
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

export type AnySource = Source | WebSource | ToolSource;

export type AskErrorCode =
  | 'ollama_unreachable'
  | 'model_missing'
  | 'timeout'
  | 'server_error'
  /** A decision on a paused call whose saved state is gone. */
  | 'not_found';

export type AskEvent =
  | { t: 'searched'; total: number }
  | { t: 'sources'; items: Source[]; meaning: boolean }
  | { t: 'query'; q: string }
  | { t: 'searchfail' }
  | { t: 'weboff' }
  /** On this computer: the web needs the server (only sent when web access is on for the chat). */
  | { t: 'awayweb' }
  /** On this computer: tools need the server (only sent when a tool server is on for the chat). */
  | { t: 'awaytools' }
  | { t: 'reading'; total: number; hosts: string[] }
  | { t: 'web'; items: WebSource[]; tried: number }
  | { t: 'tool'; server: string; tool: string }
  | { t: 'toolresult'; source: ToolSource }
  | { t: 'toolfail'; server: string; tool: string; reason: 'unreachable' | 'failed' }
  | { t: 'denied'; server: string; tool: string }
  | {
      t: 'approve';
      id: string;
      server: string;
      tool: string;
      args: Record<string, unknown>;
      readOnly: boolean;
    }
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
  /** The model can call tools (Ollama's `tools` capability). */
  tools: boolean;
}

/** `waiting`: paused on a tool call that needs the owner's OK. */
export type TurnState = 'done' | 'stopped' | 'failed' | 'waiting';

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
  /** Answered on this computer with web access on: the web needed the server. */
  webAway?: boolean;
  /** Answered on this computer with a tool server on: tools needed the server. */
  toolsAway?: boolean;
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
  /** The tool calls of the turn, in order; null when it made none. */
  tools: ToolStep[] | null;
  /** Written by the Ollama on the owner's computer while the server was away. */
  local: boolean;
  createdAt: string;
}

export type TurnInput = Omit<
  Turn,
  'id' | 'position' | 'createdAt' | 'mode' | 'research' | 'tools' | 'local'
> & {
  mode?: Turn['mode'];
  local?: boolean;
  research?: ResearchSteps | null;
  tools?: ToolStep[] | null;
};

export interface ChatSummary {
  id: string;
  title: string;
  updatedAt: string;
  /** First non-empty line of the first answer, markdown and [n] markers stripped. */
  firstAnswerLine: string;
  /** A tool call in this chat waits for the owner's OK. */
  waiting: boolean;
}

export interface Chat {
  id: string;
  title: string;
  model: string | null;
  contextK: ContextK | null;
  think: AskThink | null;
  /** Research may search the web in this chat. */
  web: boolean;
  /** Ids of the tool servers switched on in this chat; ones since removed may still be in it. */
  tools: string[];
  createdAt: string;
  updatedAt: string;
  turns: Turn[];
}

export interface NewChat {
  /** Made on the device (an offline chat): the server keeps it, so pushing it twice is harmless. */
  id?: string;
  title: string;
  model?: string | null;
  contextK?: ContextK | null;
  think?: AskThink | null;
  web?: boolean;
  tools?: string[];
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
