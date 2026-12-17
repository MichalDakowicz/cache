import { createClient } from 'npm:@supabase/supabase-js@2.45.4';
import type { Scope } from './askRequest.ts';
import { serverError } from './ctx.ts';
import { pendingStoreOn, type PendingDb } from './toolPending.ts';
import type { PendingStore } from './toolTypes.ts';

/** The service-role client, used for ai_tool_pending only and made when a run first needs it. */
function serviceDb(): PendingDb {
  const url = Deno.env.get('SUPABASE_URL') ?? '';
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  if (url === '' || key === '') throw serverError('service_key');
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  }) as unknown as PendingDb;
}

/** The saved approval of one turn of a chat (see toolPending.ts). */
export const pendingStore = (chat: string, position: number, scope: Scope): PendingStore =>
  pendingStoreOn(serviceDb, chat, position, serverError, scope);
