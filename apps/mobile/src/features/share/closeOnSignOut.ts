import type { SessionState } from '../connect/sessionStore';

interface Sessions {
  get: () => SessionState;
  subscribe: (fn: () => void) => () => void;
}

/** A sign-out while the card waits leaves an empty see-through window: it is closed. */
export function closeOnSignOut(sessions: Sessions, close: () => void): () => void {
  let was = sessions.get().status === 'connected';
  return sessions.subscribe(() => {
    const is = sessions.get().status === 'connected';
    if (was && !is) close();
    was = is;
  });
}
