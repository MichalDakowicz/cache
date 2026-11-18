import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';

const TOPIC = 'cache-devices';
const EVENT = 'revoked';

/** The latest removal of a listening channel still under way. The topic is app-wide, so so is this. */
let leaving: Promise<void> | null = null;

/**
 * A signed-out device cannot see its own row change (RLS hides it), so whoever signs a device out
 * also says so on this channel. The message is only the device id; the device that hears its own
 * id asks the server, which stays the one that decides.
 */
export async function announceRevoked(client: SupabaseClient, id: string): Promise<void> {
  // the topic is fixed: wait out a channel still leaving (looping, since another waiter may have
  // started a new one by the time we wake), then use a listener's channel if one took the topic
  while (leaving) await leaving;
  const held = client.getChannels().find((c) => c.topic === `realtime:${TOPIC}`);
  if (held) {
    await held.httpSend(EVENT, { type: 'revoked', id });
    return;
  }
  // a listener waits out ours from the moment it exists (not only once its removal starts)
  const channel = client.channel(TOPIC);
  let gone: () => void = () => undefined;
  const done = new Promise<void>((resolve) => (gone = resolve));
  leaving = done;
  void done.then(() => {
    if (leaving === done) leaving = null;
  });
  try {
    await channel.httpSend(EVENT, { type: 'revoked', id });
  } finally {
    await client.removeChannel(channel).then(gone, gone);
  }
}

function listen(
  client: SupabaseClient,
  onRevoked: (id: string) => void,
  untilGone: boolean,
): () => Promise<void> {
  let channel: RealtimeChannel | undefined;
  let stopped = false;
  const begin = () => {
    channel = client
      .channel(TOPIC)
      .on('broadcast', { event: EVENT }, (message) => {
        const id = (message.payload as { id?: unknown } | undefined)?.id;
        if (typeof id === 'string') onRevoked(id);
      })
      .subscribe();
  };
  // a channel still leaving would be handed back by the client and never subscribe
  let wait: Promise<void> | null = null;
  if (untilGone && leaving) {
    // loop: whoever wakes first may start a new removal on the same topic
    wait = (async () => {
      while (leaving) await leaving;
      if (!stopped) begin();
    })();
  } else begin();
  return async () => {
    stopped = true;
    if (!channel) return wait ?? undefined;
    const removal = client.removeChannel(channel).then(() => undefined);
    if (!untilGone) return removal;
    const done = removal.catch(() => undefined);
    leaving = done;
    void done.then(() => {
      if (leaving === done) leaving = null;
    });
    return removal;
  };
}

/**
 * Like `listenRevoked`, but the returned stop resolves once the channel has really been removed,
 * and a listener started while an earlier one is still leaving waits for that before it subscribes
 * (the topic is fixed, so it would otherwise be handed the leaving channel and never subscribe).
 */
export function listenRevokedUntilGone(
  client: SupabaseClient,
  onRevoked: (id: string) => void,
): () => Promise<void> {
  return listen(client, onRevoked, true);
}

/** Calls onRevoked with the id of every device signed out from anywhere; returns the unsubscribe. */
export function listenRevoked(client: SupabaseClient, onRevoked: (id: string) => void): () => void {
  const stop = listen(client, onRevoked, false);
  return () => void stop();
}
