import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';
import { announceRevoked, listenRevoked, listenRevokedUntilGone } from './broadcast';

type Handler = (message: { payload?: unknown }) => void;

function fakeClient() {
  const handlers: Handler[] = [];
  const sent: { event: string; payload: unknown }[] = [];
  const removed: unknown[] = [];
  let held: { topic: string } | undefined;
  const channel = {
    topic: 'realtime:cache-devices',
    on: (_type: string, _filter: unknown, fn: Handler) => {
      handlers.push(fn);
      return channel;
    },
    subscribe: () => {
      held = channel;
      return channel;
    },
    httpSend: (event: string, payload: unknown) => {
      sent.push({ event, payload });
      return Promise.resolve({ success: true as const });
    },
  };
  const client = {
    channel: () => channel,
    getChannels: () => (held ? [held] : []),
    removeChannel: (c: unknown) => {
      removed.push(c);
      if (c === held) held = undefined;
      return Promise.resolve('ok');
    },
  } as unknown as SupabaseClient;
  return { client, handlers, sent, removed };
}

describe('revoked broadcast', () => {
  it('sends only the id, and removes a channel it made just to send', async () => {
    const f = fakeClient();
    await announceRevoked(f.client, 'dev-1');
    expect(f.sent).toEqual([{ event: 'revoked', payload: { type: 'revoked', id: 'dev-1' } }]);
    expect(f.removed).toHaveLength(1);
  });

  it('leaves the channel this page listens on alone', async () => {
    const f = fakeClient();
    const off = listenRevoked(f.client, () => undefined);
    await announceRevoked(f.client, 'dev-1');
    expect(f.removed).toHaveLength(0);
    off();
    expect(f.removed).toHaveLength(1);
  });

  it('hands the id of a signed-out device to the listener and ignores anything else', () => {
    const f = fakeClient();
    const heard = vi.fn();
    listenRevoked(f.client, heard);
    f.handlers.forEach((h) => {
      h({ payload: { type: 'revoked', id: 'dev-2' } });
      h({ payload: { id: 7 } });
      h({});
    });
    expect(heard).toHaveBeenCalledTimes(1);
    expect(heard).toHaveBeenCalledWith('dev-2');
  });
});

describe('listenRevokedUntilGone', () => {
  it('resolves its stop only once the channel is removed', async () => {
    let finish: () => void = () => undefined;
    const channel = { on: () => channel, subscribe: () => channel };
    const client = {
      channel: () => channel,
      removeChannel: () => new Promise((resolve) => (finish = () => resolve('ok'))),
    } as unknown as SupabaseClient;
    const stop = listenRevokedUntilGone(client, () => undefined);
    let gone = false;
    const done = stop().then(() => (gone = true));
    await Promise.resolve();
    expect(gone).toBe(false);
    finish();
    await done;
    expect(gone).toBe(true);
  });

  it('a listener started while the last one is still leaving subscribes once that is done', async () => {
    let finish: () => void = () => undefined;
    let subscribes = 0;
    const channel = {
      on: () => channel,
      subscribe: () => {
        subscribes++;
        return channel;
      },
    };
    const client = {
      channel: () => channel,
      removeChannel: () => new Promise((resolve) => (finish = () => resolve('ok'))),
    } as unknown as SupabaseClient;
    const stopA = listenRevokedUntilGone(client, () => undefined);
    expect(subscribes).toBe(1);
    const leaving = stopA();
    const stopB = listenRevokedUntilGone(client, () => undefined);
    await Promise.resolve();
    expect(subscribes).toBe(1);
    finish();
    await leaving;
    await Promise.resolve();
    expect(subscribes).toBe(2);
    void stopB();
    finish();
  });
});

describe('announce and listener waiting on the same removal', () => {
  it('the listener ends on its own subscribed channel, which the announce does not remove', async () => {
    let finish: () => void = () => undefined;
    let held: { topic: string; subscribed: boolean } | undefined;
    const removed: unknown[] = [];
    const sent: unknown[] = [];
    const made: { topic: string; subscribed: boolean }[] = [];
    const client = {
      getChannels: () => (held ? [held] : []),
      channel: () => {
        const c = {
          topic: 'realtime:cache-devices',
          subscribed: false,
          on: () => c,
          subscribe: () => {
            c.subscribed = true;
            held = c;
            return c;
          },
          httpSend: (_e: string, p: unknown) => {
            sent.push(p);
            return Promise.resolve({ success: true });
          },
        };
        made.push(c);
        return c;
      },
      removeChannel: (c: unknown) => {
        removed.push(c);
        if (c === held) held = undefined;
        // only the first removal (the leaving listener) is held open
        if (removed.length > 1) return Promise.resolve('ok');
        return new Promise((r) => (finish = () => r('ok')));
      },
    } as unknown as SupabaseClient;

    // an earlier listener is leaving
    const stopA = listenRevokedUntilGone(client, () => undefined);
    const leaving = stopA();
    const first = made[0]!;
    // an announce and a listener both wait on that removal
    const announced = announceRevoked(client, 'dev-1');
    const stopB = listenRevokedUntilGone(client, () => undefined);
    finish();
    await leaving;
    await announced;
    await Promise.resolve();
    const listener = made[made.length - 1]!;
    expect(listener).not.toBe(first);
    expect(listener.subscribed).toBe(true);
    expect(removed).not.toContain(listener);
    expect(sent).toHaveLength(1);
    void stopB();
  });
});

describe('announceRevoked with a listener starting meanwhile', () => {
  it('the listener subscribes on a fresh channel only after the announce channel is removed', async () => {
    const resolvers: (() => void)[] = [];
    const made: { subscribed: boolean }[] = [];
    let sendDone: () => void = () => undefined;
    const client = {
      getChannels: () => [],
      channel: () => {
        const c = {
          subscribed: false,
          on: () => c,
          subscribe: () => {
            c.subscribed = true;
            return c;
          },
          httpSend: () => new Promise((r) => (sendDone = () => r({ success: true }))),
        };
        made.push(c);
        return c;
      },
      removeChannel: () => new Promise((r) => resolvers.push(() => r('ok'))),
    } as unknown as SupabaseClient;

    const announced = announceRevoked(client, 'dev-1');
    await Promise.resolve();
    const stop = listenRevokedUntilGone(client, () => undefined);
    sendDone();
    await Promise.resolve();
    await Promise.resolve();
    expect(made).toHaveLength(1);
    expect(made[0]!.subscribed).toBe(false);
    resolvers[0]!();
    await announced;
    await Promise.resolve();
    expect(made).toHaveLength(2);
    expect(made[1]!.subscribed).toBe(true);
    void stop();
  });
});
