import { describe, expect, it, vi } from 'vitest';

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
