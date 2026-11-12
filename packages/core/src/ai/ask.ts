import { getClient } from '../auth';
import { toApiError, type Thrown } from './error';
import { streamOp } from './stream';
import type { AskEvent, AskRequest, ChatModelInfo, PullEvent } from './types';

const ASK_EVENTS = new Set(['searched', 'sources', 'writing', 'think', 'token', 'done', 'error']);
const PULL_EVENTS = new Set(['progress', 'continue', 'done', 'error']);
/** The server stops a pull at its per-request cap and says `continue`; each call resumes it. */
const MAX_PULL_CALLS = 20;
/** Calls in a row that end in `continue` without the progress going up: the pull is stuck. */
const MAX_STALLED_CALLS = 2;
const MAX_PULL_MS = 60 * 60_000;

type PullWire = PullEvent | { t: 'continue' };

/** Streams one question. Find ends with `done` right after `sources`; Ask after the answer. */
export const askStream = (req: AskRequest, signal: AbortSignal): AsyncIterable<AskEvent> =>
  streamOp<AskEvent>({ op: 'ask', ...req }, signal, ASK_EVENTS);

/** Pulls a model, resuming across the server's per-request cap; progress never goes down. */
export async function* pullStream(name: string, signal: AbortSignal): AsyncGenerator<PullEvent> {
  let best = 0;
  let stalled = 0;
  const started = Date.now();
  for (let call = 0; call < MAX_PULL_CALLS; call++) {
    const before = best;
    let more = false;
    for await (const event of streamOp<PullWire>({ op: 'pull', name }, signal, PULL_EVENTS)) {
      if (event.t === 'continue') {
        more = true;
      } else if (event.t === 'progress') {
        best = Math.max(best, event.pct);
        yield { t: 'progress', pct: best };
      } else {
        yield event;
      }
    }
    if (!more) return;
    stalled = best > before ? 0 : stalled + 1;
    if (stalled >= MAX_STALLED_CALLS || Date.now() - started > MAX_PULL_MS) {
      yield { t: 'error', code: 'timeout' };
      return;
    }
  }
  yield { t: 'error', code: 'server_error' };
}

/** The installed chat models; `reachable: false` when the server cannot reach Ollama. */
export async function aiModels(): Promise<{ reachable: boolean; models: ChatModelInfo[] }> {
  const { data, error } = await getClient().functions.invoke('ai', { body: { op: 'models' } });
  if (error) throw await toApiError(error as Thrown);
  return data as { reachable: boolean; models: ChatModelInfo[] };
}
