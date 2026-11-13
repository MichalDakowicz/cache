/** Calls to the Ollama on this computer. Nothing here logs or keeps a prompt, text or vector. */

/** "Not reachable": the network, CORS or the timeout stopped the call before Ollama answered. */
export class OwnUnreachable extends Error {
  constructor() {
    super('own ollama unreachable');
  }
}

/** Ollama answered, but not with what was asked (an error status or an unreadable body). */
export class OwnFailed extends Error {
  constructor(readonly status: number | null) {
    super('own ollama failed');
  }
}

export const canonicalModel = (name: string): string => name.replace(/:latest$/, '');

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** The server's search model stays loaded for a while after a query; the same here. */
const KEEP_ALIVE = '30m';
const SHORT_MS = 3000;
const EMBED_MS = 60_000;
const LONG_MS = 60 * 60_000;

function withTimeout(
  signal: AbortSignal | undefined,
  ms: number,
): { signal: AbortSignal; done: () => void } {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms);
  return {
    signal: signal ? AbortSignal.any([signal, ctl.signal]) : ctl.signal,
    done: () => clearTimeout(timer),
  };
}

async function send(
  url: string,
  path: string,
  body: unknown,
  signal: AbortSignal | undefined,
  ms: number,
): Promise<{ res: Response; done: () => void }> {
  const t = withTimeout(signal, ms);
  try {
    const res = await fetch(`${url}${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      ...(body === undefined
        ? {}
        : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
      signal: t.signal,
    }).catch(() => {
      // a caller's own abort is the caller's to handle
      if (signal?.aborted) throw signal.reason ?? new DOMException('Aborted', 'AbortError');
      throw new OwnUnreachable();
    });
    if (!res.ok) {
      await res.body?.cancel().catch(() => undefined);
      throw new OwnFailed(res.status);
    }
    return { res, done: t.done };
  } catch (e) {
    t.done();
    throw e;
  }
}

async function json(
  url: string,
  path: string,
  body: unknown,
  signal: AbortSignal | undefined,
  ms: number,
): Promise<unknown> {
  const { res, done } = await send(url, path, body, signal, ms);
  try {
    return await res.json();
  } catch {
    throw new OwnFailed(res.status);
  } finally {
    done();
  }
}

export interface OwnModel {
  name: string;
  sizeBytes: number;
}

/** The models installed on this computer's Ollama. */
export async function ownTags(url: string, signal?: AbortSignal): Promise<OwnModel[]> {
  const payload = await json(url, '/api/tags', undefined, signal, SHORT_MS);
  if (!isRecord(payload) || !Array.isArray(payload.models)) throw new OwnFailed(null);
  return payload.models.flatMap((m): OwnModel[] =>
    isRecord(m) && typeof m.name === 'string' && m.name
      ? [{ name: canonicalModel(m.name), sizeBytes: typeof m.size === 'number' ? m.size : 0 }]
      : [],
  );
}

export interface OwnShow {
  /** Can write answers (Ollama's `completion` capability). */
  chat: boolean;
  /** Is an embedding model. */
  embedding: boolean;
  thinking: boolean;
  tools: boolean;
  contextLength: number | null;
  dims: number | null;
}

/** A model's numbers live under its architecture's prefix, e.g. gemma3.context_length. */
function info(show: Record<string, unknown>, field: string): number | null {
  const mi = show.model_info;
  if (!isRecord(mi)) return null;
  const arch = mi['general.architecture'];
  const direct = typeof arch === 'string' ? mi[`${arch}.${field}`] : undefined;
  const found =
    typeof direct === 'number'
      ? direct
      : Object.entries(mi).find(([k, v]) => k.endsWith(`.${field}`) && typeof v === 'number')?.[1];
  return typeof found === 'number' && found > 0 ? found : null;
}

export async function ownShow(url: string, model: string, signal?: AbortSignal): Promise<OwnShow> {
  const payload = await json(url, '/api/show', { model }, signal, SHORT_MS);
  if (!isRecord(payload)) throw new OwnFailed(null);
  const caps = Array.isArray(payload.capabilities) ? payload.capabilities : [];
  return {
    chat: caps.includes('completion'),
    embedding: caps.includes('embedding'),
    thinking: caps.includes('thinking'),
    tools: caps.includes('tools'),
    contextLength: info(payload, 'context_length'),
    dims: info(payload, 'embedding_length'),
  };
}

/** One vector per input, in order; null when Ollama sent something else. */
export async function ownEmbed(
  url: string,
  model: string,
  inputs: string[],
  signal?: AbortSignal,
): Promise<number[][] | null> {
  const payload = await json(
    url,
    '/api/embed',
    { model, input: inputs, truncate: true, keep_alive: KEEP_ALIVE },
    signal,
    EMBED_MS,
  );
  if (!isRecord(payload) || !Array.isArray(payload.embeddings)) return null;
  const vectors = payload.embeddings as unknown[];
  const ok =
    vectors.length === inputs.length &&
    vectors.every(
      (v) => Array.isArray(v) && v.every((n) => typeof n === 'number' && Number.isFinite(n)),
    );
  return ok ? (vectors as number[][]) : null;
}

/** Reads a newline-delimited JSON body; a line that is not JSON is skipped. */
async function lines(
  res: Response,
  onLine: (line: Record<string, unknown>) => void,
): Promise<void> {
  if (!res.body) throw new OwnFailed(res.status);
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let rest = '';
  const take = (raw: string) => {
    if (!raw.trim()) return;
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (isRecord(parsed)) onLine(parsed);
    } catch {
      // a half line from a broken stream: nothing to say about it
    }
  };
  for (;;) {
    const { done, value } = await reader.read().catch((e: unknown) => {
      if (e instanceof DOMException && e.name === 'AbortError') throw e;
      throw new OwnUnreachable();
    });
    if (done) break;
    rest += decoder.decode(value, { stream: true });
    const parts = rest.split('\n');
    rest = parts.pop() ?? '';
    parts.forEach(take);
  }
  take(rest + decoder.decode());
}

export interface OwnStreamOptions {
  signal?: AbortSignal;
  onLine: (line: Record<string, unknown>) => void;
}

/** A chat request streamed as Ollama's NDJSON lines; `stream` is forced on. */
export async function ownChatStream(
  url: string,
  body: Record<string, unknown>,
  { signal, onLine }: OwnStreamOptions,
): Promise<void> {
  // an answer takes as long as it takes: only the caller's signal stops it
  const { res, done } = await send(url, '/api/chat', { ...body, stream: true }, signal, LONG_MS);
  try {
    await lines(res, onLine);
  } finally {
    done();
  }
}

export interface OwnPullOptions {
  signal?: AbortSignal;
  /** 0 to 100, as the pull advances. */
  onProgress: (pct: number) => void;
}

/** Pulls a model; resolves once Ollama says it has it, throws OwnFailed when it says otherwise. */
export async function ownPull(url: string, model: string, opts: OwnPullOptions): Promise<void> {
  const { res, done } = await send(url, '/api/pull', { model, stream: true }, opts.signal, LONG_MS);
  let ok = false;
  let failed = false;
  try {
    await lines(res, (line) => {
      if (typeof line.error === 'string') failed = true;
      if (line.status === 'success') ok = true;
      if (typeof line.total === 'number' && line.total > 0 && typeof line.completed === 'number') {
        opts.onProgress(Math.min(100, Math.floor((line.completed / line.total) * 100)));
      }
    });
  } finally {
    done();
  }
  if (failed || !ok) throw new OwnFailed(null);
}
