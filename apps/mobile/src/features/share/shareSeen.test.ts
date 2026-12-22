import { describe, expect, it } from 'vitest';
import { createStore } from '../../lib/store';
import type { LockState } from '../../lib/lockDecision';
import type { SessionState } from '../connect/sessionStore';
import { launch, settle, setup } from './shareKit';
import { createShareSeen } from './shareSeen';

function setupSeen() {
  const session = createStore<SessionState>({ status: 'connected', leaving: false });
  const lock = createStore<{ state: LockState }>({ state: { phase: 'checking' } });
  const { seen, watch, windowUp } = createShareSeen(session, lock);
  return {
    ...setup({ seen, watch }),
    windowUp,
    open: () => lock.set({ state: { phase: 'open' } }),
  };
}

describe('a card whose window was left behind the lock', () => {
  it('stays asleep when Cache itself is opened later', async () => {
    const t = setupSeen();
    const gone = t.windowUp();
    t.card.arrive(launch(['gone']));
    gone();
    t.open();
    await settle();
    // or Cache says "images only" about a share that was given up
    expect([t.said, t.closed]).toEqual([[], []]);
  });

  it('still wakes when the old window goes after the next is up', async () => {
    const t = setupSeen();
    const gone = t.windowUp();
    t.windowUp();
    t.card.arrive(launch(['ok1']));
    gone();
    t.open();
    await t.card.idle();
    expect(t.card.view.get().pictures).toHaveLength(1);
  });
});
