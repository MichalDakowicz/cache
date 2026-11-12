import { getClient } from '../auth';
import { toApiError, type Thrown } from './error';
import { streamOp } from './stream';
import type { AskEvent, AskRequest, ChatModelInfo, PullEvent } from './types';

const ASK_EVENTS = new Set(['searched', 'sources', 'writing', 'think', 'token', 'done', 'error']);
const PULL_EVENTS = new Set(['progress', 'done', 'error']);

/** Streams one question. Find ends with `done` right after `sources`; Ask after the answer. */
export const askStream = (req: AskRequest, signal: AbortSignal): AsyncIterable<AskEvent> =>
  streamOp<AskEvent>({ op: 'ask', ...req }, signal, ASK_EVENTS);

export const pullStream = (name: string, signal: AbortSignal): AsyncIterable<PullEvent> =>
  streamOp<PullEvent>({ op: 'pull', name }, signal, PULL_EVENTS);

/** The installed chat models; `reachable: false` when the server cannot reach Ollama. */
export async function aiModels(): Promise<{ reachable: boolean; models: ChatModelInfo[] }> {
  const { data, error } = await getClient().functions.invoke('ai', { body: { op: 'models' } });
  if (error) throw await toApiError(error as Thrown);
  return data as { reachable: boolean; models: ChatModelInfo[] };
}
