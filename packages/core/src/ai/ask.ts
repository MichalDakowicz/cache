import { getClient } from '../auth';
import { toApiError, type Thrown } from './error';
import { streamOp } from './stream';
import type { AskEvent, AskRequest, ChatModelInfo, PullEvent, ResearchResume } from './types';

const ASK_EVENTS = new Set([
  'searched',
  'sources',
  'query',
  'searchfail',
  'weboff',
  'reading',
  'web',
  'tool',
  'toolresult',
  'toolfail',
  'denied',
  'approve',
  'writing',
  'think',
  'token',
  'continue',
  'done',
  'error',
]);
const PULL_EVENTS = new Set(['progress', 'continue', 'done', 'error']);
/** The server stops a pull at its per-request cap and says `continue`; each call resumes it. */
const MAX_PULL_CALLS = 20;
/** Calls in a row that end in `continue` without the progress going up: the pull is stuck. */
const MAX_STALLED_CALLS = 2;
const MAX_PULL_MS = 60 * 60_000;
/** A research run (searching and writing, over as many requests as it takes) ends after this. */
const MAX_RESEARCH_MS = 10 * 60_000;
/** Windows in a row that end in `continue` without a new token: the write-up is stuck. */
const MAX_IDLE_WINDOWS = 2;
/** The server takes at most this much of the answer so far back (MAX_PARTIAL there). */
const MAX_PARTIAL = 32_000;
/** ...and at most this many bytes of it as JSON (MAX_PARTIAL_BYTES there): control characters escape to six. */
const MAX_PARTIAL_BYTES = 3 * MAX_PARTIAL + 2;
const partialBytes = (partial: string): number =>
  new TextEncoder().encode(JSON.stringify(partial)).length;

type PullWire = PullEvent | { t: 'continue' };

/** Streams one question. Find ends with `done` right after `sources`; Ask after the answer. */
export const askStream = (req: AskRequest, signal: AbortSignal): AsyncIterable<AskEvent> =>
  streamOp<AskEvent>({ op: 'ask', ...req }, signal, ASK_EVENTS);

/**
 * Runs a research request and reports its events. When the server hands the write-up on
 * (`continue`) it asks again with the resume and the answer so far; the later windows only add
 * `think`, `token`, `done` and `error`, so the caller sees one run. It ends with a timeout error
 * after about ten minutes or two windows in a row without a new token. Aborts throw like askStream.
 */
export async function researchStream(
  req: AskRequest,
  onEvent: (event: AskEvent) => void,
  signal: AbortSignal,
): Promise<void> {
  const started = Date.now();
  let partial = '';
  let resume: ResearchResume | undefined;
  let idle = 0;
  for (;;) {
    // A continuation carries only the resume (the history and context are inside it) and the scope.
    const scope = {
      ...(req.workspace === undefined ? {} : { workspace: req.workspace }),
      ...(req.folder === undefined ? {} : { folder: req.folder }),
    };
    const body: AskRequest = resume
      ? { mode: 'research', q: req.q, resume, partial, ...scope }
      : { ...req, mode: 'research' };
    let next: ResearchResume | null = null;
    let tokens = 0;
    for await (const event of askStream(body, signal)) {
      if (event.t === 'continue') {
        next = event.resume;
        continue;
      }
      if (event.t === 'token') {
        partial += event.d;
        tokens++;
      } else if (resume && event.t !== 'think' && event.t !== 'done' && event.t !== 'error') {
        continue;
      }
      onEvent(event);
    }
    if (!next) return;
    idle = tokens > 0 ? 0 : idle + 1;
    if (
      idle >= MAX_IDLE_WINDOWS ||
      partial.length > MAX_PARTIAL ||
      partialBytes(partial) > MAX_PARTIAL_BYTES ||
      Date.now() - started > MAX_RESEARCH_MS
    ) {
      onEvent({ t: 'error', code: 'timeout' });
      return;
    }
    resume = next;
  }
}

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
