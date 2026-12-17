import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.45.4';
import type { Scope } from './askRequest.ts';
import { shapeSettings, type Settings } from './lib.ts';
import type { PendingStore } from './toolTypes.ts';

/** `deadline` is the epoch time by which the request must be done; `keep` runs work after the reply. */
export type Ctx = {
  db: SupabaseClient;
  ollama: string;
  /** The owner's SearXNG, trusted and server-configured; empty when unset. */
  searx: string;
  deadline: number;
  /** When the request began (the time cap of a stream counts from here). */
  started: number;
  keep: (p: Promise<unknown>) => void;
  /** The approvals a paused tool run waits on, in one chat (service role; see toolStore.ts). */
  pending: (chat: string, position: number, scope: Scope) => PendingStore;
};

/** `log` is a database error code, never text from a note, doc or query. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly log: string | null = null,
  ) {
    super(code);
  }
}

export const unreachable = () => new HttpError(503, 'ollama_unreachable');
export const serverError = (log: string | null = null) => new HttpError(500, 'server_error', log);

/** The data of a database answer; an error becomes a 500 that logs only its code. */
export function rows<T>(res: { data: T | null; error: { code?: string } | null }): T {
  if (res.error || res.data === null) throw serverError(res.error?.code ?? 'empty');
  return res.data;
}

/** The stored settings with Research's web switch (a default for new chats). */
export type StoredSettings = Settings & { web: boolean };

export async function loadSettings(ctx: Ctx): Promise<StoredSettings> {
  const res = await ctx.db
    .from('ai_settings')
    .select('chat_model, context_k, search_model, web')
    .limit(1)
    .maybeSingle();
  const settings = shapeSettings(res.data);
  if (res.error || !settings) throw serverError(res.error?.code ?? 'settings');
  return { ...settings, web: (res.data as { web?: unknown }).web === true };
}
