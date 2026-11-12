import type { SupabaseClient } from '@supabase/supabase-js';
import { OWNER_KEY } from './signInWipe';

export function storedOwner(): string | null {
  try {
    return localStorage.getItem(OWNER_KEY);
  } catch {
    return null;
  }
}

export function saveOwner(id: string | null): void {
  if (!id) return;
  try {
    localStorage.setItem(OWNER_KEY, id);
  } catch {
    /* without it a different owner at this address is not noticed */
  }
}

/** Who this session belongs to; read from the session in hand, no network. */
export async function ownerOf(client: SupabaseClient): Promise<string | null> {
  try {
    const { data } = await client.auth.getSession();
    return data.session?.user.id ?? null;
  } catch {
    return null;
  }
}
