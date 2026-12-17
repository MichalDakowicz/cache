import { joinedTags } from './content';
import type { LocalStore } from './localStore';
import type { SyncRemote } from './remote';
import { isNetworkError } from './status';
import { isContentTable, type ServerRow, type SyncTable } from './types';

const KEY = 'tagsDirty';
interface Dirty {
  table: SyncTable;
  id: string;
}

const dirtyList = async (store: LocalStore) => (await store.getMeta<Dirty[]>(KEY)) ?? [];
const without = (list: Dirty[], table: SyncTable, id: string) =>
  list.filter((d) => !(d.table === table && d.id === id));

async function setDirty(store: LocalStore, table: SyncTable, id: string, dirty: boolean) {
  const list = await dirtyList(store);
  const next = without(list, table, id);
  if (dirty) next.push({ table, id });
  if (next.length !== list.length || dirty) await store.setMeta(KEY, next);
}

async function markDirty(store: LocalStore, table: SyncTable, ids: string[]) {
  const list = await dirtyList(store);
  const have = new Set(list.filter((d) => d.table === table).map((d) => d.id));
  const added = ids.filter((id) => !have.has(id)).map((id) => ({ table, id }));
  if (added.length) await store.setMeta(KEY, [...list, ...added]);
}

/**
 * Tags of rows that were just inserted, in one go. The rows come back with their tags in the
 * joined shape; when the server fails they come back as they are and are remembered, as above.
 */
export async function refreshTagsMany(
  store: LocalStore,
  remote: SyncRemote,
  table: SyncTable,
  rows: ServerRow[],
): Promise<ServerRow[]> {
  if (!isContentTable(table)) return rows;
  const items = rows.flatMap((r) =>
    typeof r.body === 'string' ? [{ id: r.id, body: r.body }] : [],
  );
  try {
    if (remote.syncTagsMany) await remote.syncTagsMany(table, items);
    else for (const { id, body } of items) await remote.syncTags(table, id, body);
  } catch {
    await markDirty(
      store,
      table,
      items.map((i) => i.id),
    ).catch(() => undefined);
    return rows;
  }
  return rows.map((r) => (typeof r.body === 'string' ? { ...r, ...joinedTags(table, r.body) } : r));
}

/**
 * Tags follow the body. A failure here never fails the save: the row is remembered and the next
 * push round tries again, so tags are not left behind until someone edits that row once more.
 */
export async function refreshTags(
  store: LocalStore,
  remote: SyncRemote,
  table: SyncTable,
  id: string,
  body: unknown,
) {
  if (typeof body !== 'string') return;
  try {
    await remote.syncTags(table, id, body);
  } catch {
    await setDirty(store, table, id, true).catch(() => undefined);
    return;
  }
  await setDirty(store, table, id, false).catch(() => undefined);
  try {
    const fresh = await remote.fetch(table, id);
    if (fresh) await store.putRows(table, [fresh]);
  } catch {
    // the next pull brings the joined tags
  }
}

/** Best effort at the start of a push round; stops quietly when the network is down. */
export async function retryDirtyTags(store: LocalStore, remote: SyncRemote) {
  for (const { table, id } of await dirtyList(store)) {
    try {
      const row = await remote.fetch(table, id);
      if (row) await remote.syncTags(table, id, String(row.body ?? ''));
      await setDirty(store, table, id, false);
    } catch (e) {
      if (isNetworkError(e)) return;
    }
  }
}
