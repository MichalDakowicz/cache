import type { SupabaseClient } from '@supabase/supabase-js';

const TOPIC = 'cache-devices';
const EVENT = 'revoked';

/**
 * A signed-out device cannot see its own row change (RLS hides it), so whoever signs a device out
 * also says so on this channel. The message is only the device id; the device that hears its own
 * id asks the server, which stays the one that decides.
 */
export async function announceRevoked(client: SupabaseClient, id: string): Promise<void> {
  const held = client.getChannels().find((c) => c.topic === `realtime:${TOPIC}`);
  const channel = held ?? client.channel(TOPIC);
  try {
    await channel.httpSend(EVENT, { type: 'revoked', id });
  } finally {
    // a channel made only to send is not kept; one this page listens on is left alone
    if (!held) await client.removeChannel(channel);
  }
}

/**
 * Like `listenRevoked`, but the returned stop resolves once the channel has really been removed.
 * The topic is fixed, so listening again before that would be handed the channel that is still
 * leaving and never subscribe.
 */
export function listenRevokedUntilGone(
  client: SupabaseClient,
  onRevoked: (id: string) => void,
): () => Promise<void> {
  const channel = client
    .channel(TOPIC)
    .on('broadcast', { event: EVENT }, (message) => {
      const id = (message.payload as { id?: unknown } | undefined)?.id;
      if (typeof id === 'string') onRevoked(id);
    })
    .subscribe();
  return async () => {
    await client.removeChannel(channel);
  };
}

/** Calls onRevoked with the id of every device signed out from anywhere; returns the unsubscribe. */
export function listenRevoked(client: SupabaseClient, onRevoked: (id: string) => void): () => void {
  const stop = listenRevokedUntilGone(client, onRevoked);
  return () => void stop();
}
