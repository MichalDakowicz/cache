import { PullProgress, isNotFound, parsePullLine } from './chatLine.ts';
import { readLines } from './ndjson.ts';
import { FIRST_BYTE_MS, postStream } from './ollamaStream.ts';
import { StreamError, type Send } from './sse.ts';

// A big model on a slow line takes a while; pings keep the connection open meanwhile.
export const PULL_CAP_MS = 30 * 60_000;
const PROGRESS_EVERY_MS = 500;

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
