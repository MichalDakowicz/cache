import { createStore } from '../../lib/store';

export interface SessionState {
  /** `checking` while the kept session is restored; `idle` is the Connect screen. */
  status: 'checking' | 'idle' | 'connecting' | 'connected';
  /** This phone is ending its own session (removed or disconnecting): no sign-out gate in between. */
  leaving: boolean;
}

export const sessionStore = createStore<SessionState>({ status: 'checking', leaving: false });

export const isLeaving = (): boolean => sessionStore.get().leaving;
