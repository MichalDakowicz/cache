import { ownPull, readOwnOllama } from '@cache/core';
import { refreshOwn, setPullProgress } from './ownStatus';
import { requestVectorSync } from './ownVectors';

let pulling = false;

/**
 * Pulls the server's search model onto this computer. Kept at module level so it goes on when
 * Settings is closed; a failure simply leaves the row asking to pull again.
 */
export function pullSearchModel(): void {
  const own = readOwnOllama();
  if (pulling || !own.on || !own.searchModel) return;
  pulling = true;
  setPullProgress(0);
  let best = 0;
  ownPull(own.url, own.searchModel, {
    onProgress: (pct) => {
      best = Math.max(best, pct);
      setPullProgress(best);
    },
  })
    .catch(() => undefined)
    .finally(() => {
      pulling = false;
      setPullProgress(null);
      void refreshOwn().then(() => requestVectorSync(0));
    });
}
