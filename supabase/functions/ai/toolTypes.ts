// The types of the tool loop (toolLoop.ts). Types only, so every importer can load it as it is.
import type { Resume } from './askRequest.ts';
import type { ChatLine } from './chatLine.ts';
import type { Outcome } from './mcpClient.ts';
import type { Message } from './prompt.ts';
import type { Offered, OllamaTool } from './toolNames.ts';

export type Think = boolean | 'low' | 'high' | null;
export type Call = {
  fn: string;
  serverId: string;
  server: string;
  tool: string;
  args: unknown;
  auto: boolean;
  readOnly: boolean;
  known: boolean;
};
/** Everything the loop needs to go on after a pause; never a token. */
export type LoopState = {
  mode: 'ask' | 'research';
  model: string;
  contextK: number;
  think: Think;
  messages: Message[];
  used: number;
  nextN: number;
  /** Characters of the model's window still free for tool results. */
  budget: number;
  /** Research only: what a write-up cut off by the time cap goes on with. */
  resume: Resume | null;
  current: Call | null;
  rest: Call[];
};
export type PendingRow = { serverId: string; server: string; tool: string; args: unknown; state: unknown };
export type PendingStore = {
  /** Replaces the approval waiting for this turn; returns the new row's id. */
  save(row: PendingRow): Promise<string>;
  /** Deletes and returns the row in one step, so a decision cannot be replayed; null when it is gone. */
  consume(id: string): Promise<PendingRow | null>;
};
export type Send = (event: Record<string, unknown>) => void;
export type Tools = { offered: Offered[]; defs: OllamaTool[] };
export type Ended = 'done' | 'paused';
export type ToolText = { server: string; tool: string; text: string };

export type LoopIO = {
  chat(body: Record<string, unknown>, signal: AbortSignal): Promise<ReadableStream<Uint8Array>>;
  lines(body: ReadableStream<Uint8Array>): AsyncIterable<string>;
  parse(line: string): ChatLine | null;
  escape(s: string): string;
  summary(text: string): string;
  fail(code: 'model_missing' | 'server_error'): Error;
  call(serverId: string, tool: string, args: Record<string, unknown>, signal: AbortSignal): Promise<Outcome>;
  store: PendingStore;
  keepAlive: string;
  /** The epoch time at which the request's stream is cut. */
  deadline: number;
  /** The tools that fit what is left of the window of this size. */
  fit(tools: Tools, contextK: number): Tools;
  /** Adds a tool result to a research resume. */
  track(resume: Resume, source: ToolText): Resume;
  /** Told of the research resume the run holds (when it takes it up and after each result). */
  onResume(resume: Resume | null): void;
};
