import { describe, expect, it, vi } from 'vitest';
import { randomToken, randomUuid } from '../src/randomToken';

const topics: string[] = [];
const removed = vi.fn();
vi.mock('../src/auth', () => ({
  getClient: () => ({
    channel: (topic: string) => {
      topics.push(topic);
      const channel = { on: () => channel, subscribe: () => channel };
      return channel;
    },
    removeChannel: removed,
  }),
}));

describe('subscriptions', () => {
  it('give every subscription its own topic and remove its channel', async () => {
    const { subscribeNotes } = await import('../src/notes/subscribe');
    const { subscribeDocs } = await import('../src/docs/subscribe');
    const stops = [
      subscribeNotes(() => {}),
      subscribeNotes(() => {}),
      subscribeDocs(() => {}),
      subscribeDocs(() => {}),
    ];
    expect(new Set(topics).size).toBe(4);
    expect(topics[0]).toMatch(/^cache-notes:/);
    expect(topics[2]).toMatch(/^cache-docs:/);
    stops.forEach((stop) => stop());
    expect(removed).toHaveBeenCalledTimes(4);
  });
});

describe('on an insecure origin (no crypto.randomUUID)', () => {
  it('still subscribes and makes ids', async () => {
    const real = globalThis.crypto;
    vi.stubGlobal('crypto', { getRandomValues: real.getRandomValues.bind(real) });
    try {
      const { subscribeNotes } = await import('../src/notes/subscribe');
      const before = topics.length;
      subscribeNotes(() => {})();
      expect(topics[before]).toMatch(/^cache-notes:[0-9a-f]{32}$/);
      expect(randomUuid()).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
      );
      expect(randomToken()).not.toBe(randomToken());
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
