import { describe, expect, it, vi } from 'vitest';
import { createStore } from '../../lib/store';
import type { SessionState } from '../connect/sessionStore';
import { closeOnSignOut } from './closeOnSignOut';

describe('closeOnSignOut', () => {
  it('closes the window when the sign-in ends, and only then', () => {
    const sessions = createStore<SessionState>({ status: 'checking', leaving: false });
    const close = vi.fn();
    closeOnSignOut(sessions, close);
    sessions.set({ status: 'connected' });
    sessions.set({ leaving: true });
    expect(close).not.toHaveBeenCalled();
    sessions.set({ status: 'idle' });
    expect(close).toHaveBeenCalledTimes(1);
  });
});
