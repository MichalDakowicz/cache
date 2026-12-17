import type { SupabaseClient } from '@supabase/supabase-js';
import { getClient } from '../auth';
import { DOC_SELECT } from '../docs/query';
import { syncDocTags } from '../docs/tagSync';
import { NOTE_SELECT } from '../notes/query';
import { syncTags, syncTagsOfNew } from '../notes/tagSync';
import { ApiError, check } from '../request';
import { isContentTable, type ServerRow, type SyncTable } from './types';

export interface SyncRemote {
  /** All rows incl. trashed/archived, with the tags join. */
  pull(table: SyncTable): Promise<ServerRow[]>;
  fetch(table: SyncTable, id: string): Promise<ServerRow | null>;
  /** A duplicate id means an earlier attempt landed: the row that is there comes back. */
  insert(table: SyncTable, row: Record<string, unknown>): Promise<ServerRow>;
  /**
   * Several new rows in one request, all or none: a refused row or a duplicate id fails the whole
   * call. Optional; without it every create goes out alone.
   */
  insertMany?(table: SyncTable, rows: Record<string, unknown>[]): Promise<ServerRow[]>;
  /** The tags of rows that were just inserted, in as few requests as the table allows. */
  syncTagsMany?(table: SyncTable, items: { id: string; body: string }[]): Promise<void>;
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

const SELECT: Record<SyncTable, string> = {
  notes: NOTE_SELECT,
  docs: DOC_SELECT,
  workspaces: '*',
  folders: '*',
  images: '*',
};
const PAGE = 1000;
/** PostgREST "not in the schema cache" and Postgres undefined_table: a server without that table yet. */
const MISSING_TABLE = new Set(['PGRST205', '42P01']);
const DUPLICATE = '23505';

async function pullPages(client: SupabaseClient, table: SyncTable): Promise<ServerRow[]> {
  const all: ServerRow[] = [];
  // the API caps one response at 1000 rows; paging by id never skips or repeats a row that
  // is written meanwhile, which an offset would
  for (let last: string | null = null; ;) {
    const rows = client.from(table).select(SELECT[table]);
    const q = (last === null ? rows : rows.gt('id', last)).order('id').limit(PAGE);
    const page = check(await q) as unknown as ServerRow[];
    all.push(...page);
    const tail = page[page.length - 1];
    if (!tail || page.length < PAGE) return all;
    last = tail.id;
  }
}

export function createSupabaseRemote(): SyncRemote {
  const fetchRow = async (client: SupabaseClient, table: SyncTable, id: string) => {
    const row = check(await client.from(table).select(SELECT[table]).eq('id', id).maybeSingle());
    return row as unknown as ServerRow | null;
  };

  return {
    async pull(table) {
      try {
        return await pullPages(getClient(), table);
      } catch (e) {
        if (!isContentTable(table) && e instanceof ApiError && MISSING_TABLE.has(e.code)) return [];
        throw e;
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
    async insertMany(table, rows) {
      // rows may carry different columns; a missing one must take its default, not NULL
      const q = getClient().from(table).insert(rows, { defaultToNull: false });
      const r = await q.select(SELECT[table]);
      return check(r) as unknown as ServerRow[];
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
      if (!isContentTable(table)) return;
      const client = getClient();
      if (table === 'notes') await syncTags(client, id, body);
      else await syncDocTags(client, id, body);
    },
    async syncTagsMany(table, items) {
      if (!isContentTable(table)) return;
      const client = getClient();
      if (table === 'notes') return syncTagsOfNew(client, items);
      for (const { id, body } of items) await syncDocTags(client, id, body);
    },
  };
}
