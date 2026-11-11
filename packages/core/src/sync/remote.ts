import type { SupabaseClient } from '@supabase/supabase-js';
import { getClient } from '../auth';
import { DOC_SELECT } from '../docs/query';
import { syncDocTags } from '../docs/tagSync';
import { NOTE_SELECT } from '../notes/query';
import { syncTags } from '../notes/tagSync';
import { check } from '../request';
import type { ServerRow, SyncTable } from './types';

export interface SyncRemote {
  /** All rows incl. trashed/archived, with the tags join. */
  pull(table: SyncTable): Promise<ServerRow[]>;
  fetch(table: SyncTable, id: string): Promise<ServerRow | null>;
  /** A duplicate id means an earlier attempt landed: the row that is there comes back. */
  insert(table: SyncTable, row: Record<string, unknown>): Promise<ServerRow>;
  /** baseUpdatedAt null = unconditional. Null when no row matched (base moved on, or the row is gone). */
  update(
    table: SyncTable,
    id: string,
    patch: Record<string, unknown>,
    baseUpdatedAt: string | null,
  ): Promise<ServerRow | null>;
  remove(table: SyncTable, id: string): Promise<void>;
  syncTags(table: SyncTable, id: string, body: string): Promise<void>;
}

const SELECT: Record<SyncTable, string> = { notes: NOTE_SELECT, docs: DOC_SELECT };
const PAGE = 1000;
const DUPLICATE = '23505';

export function createSupabaseRemote(): SyncRemote {
  const fetchRow = async (client: SupabaseClient, table: SyncTable, id: string) => {
    const row = check(await client.from(table).select(SELECT[table]).eq('id', id).maybeSingle());
    return row as unknown as ServerRow | null;
  };

  return {
    async pull(table) {
      const client = getClient();
      const all: ServerRow[] = [];
      // the API caps one response at 1000 rows; a stable order keeps the pages from overlapping
      for (let from = 0; ; from += PAGE) {
        const page = check(
          await client
            .from(table)
            .select(SELECT[table])
            .order('id')
            .range(from, from + PAGE - 1),
        ) as unknown as ServerRow[];
        all.push(...page);
        if (page.length < PAGE) return all;
      }
    },
    fetch: (table, id) => fetchRow(getClient(), table, id),
    async insert(table, row) {
      const client = getClient();
      const r = await client.from(table).insert(row).select(SELECT[table]).single();
      if (r.error?.code === DUPLICATE) {
        const existing = await fetchRow(client, table, String(row.id));
        if (existing) return existing;
      }
      return check(r) as unknown as ServerRow;
    },
    async update(table, id, patch, baseUpdatedAt) {
      let q = getClient().from(table).update(patch).eq('id', id);
      if (baseUpdatedAt !== null) q = q.eq('updated_at', baseUpdatedAt);
      return check(await q.select(SELECT[table]).maybeSingle()) as unknown as ServerRow | null;
    },
    async remove(table, id) {
      check(await getClient().from(table).delete().eq('id', id));
    },
    async syncTags(table, id, body) {
      const client = getClient();
      if (table === 'notes') await syncTags(client, id, body);
      else await syncDocTags(client, id, body);
    },
  };
}
