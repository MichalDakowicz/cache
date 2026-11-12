import { PullProgress, isNotFound, parsePullLine } from './chatLine.ts';
import { readLines } from './ndjson.ts';
import { FIRST_BYTE_MS, postStream } from './ollamaStream.ts';
import { StreamError, type Send } from './sse.ts';

// A big model on a slow line takes a while; pings keep the connection open meanwhile.
// One request is cut at 380 s (the worker limit is 400 s) with a `continue` event; the client asks
// again and Ollama resumes the partial download.
export const PULL_CAP = { ms: 380_000, event: { t: 'continue' } };
const PROGRESS_EVERY_MS = 500;

// Events sent: { t: 'progress', pct } (0-99, never down within a request), { t: 'done' }, { t: 'error', code },
// and { t: 'continue' } when PULL_CAP cuts the request while Ollama is still pulling: the client
// asks again with the same name and keeps the highest pct it has seen.
export const opPull = (base: string, name: string) => async (send: Send, signal: AbortSignal) => {
  const body = await postStream(base, '/api/pull', { model: name, stream: true }, signal, FIRST_BYTE_MS, 'not_found');
  const progress = new PullProgress();
  let sentAt = 0;
  let sentPct = -1;
  for await (const raw of readLines(body)) {
    const line = parsePullLine(raw);
    if (!line) continue;
    if (line.error !== undefined) {
      throw new StreamError(isNotFound(line.error) ? 'not_found' : 'server_error', 'ollama error line');
    }
    if (line.success) {
      send({ t: 'done' });
      return;
    }
    const pct = progress.update(line);
    if (pct !== sentPct && Date.now() - sentAt >= PROGRESS_EVERY_MS) {
      sentAt = Date.now();
      sentPct = pct;
      send({ t: 'progress', pct });
    }
  }
  throw new StreamError('server_error', 'ollama stream ended');
};
