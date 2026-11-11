import type { LocalStore } from './localStore';
import type { SyncTable } from './types';

const KEY = 'tombstones';
const KEEP = 500;
const tag = (table: SyncTable, id: string) => `${table}:${id}`;

/** Rows this device deleted: a late edit of one must not bring it back. */
export async function addTombstone(store: LocalStore, table: SyncTable, id: string) {
  const list = ((await store.getMeta<string[]>(KEY)) ?? []).filter((t) => t !== tag(table, id));
  await store.setMeta(KEY, [...list, tag(table, id)].slice(-KEEP));
}

export async function clearTombstone(store: LocalStore, table: SyncTable, id: string) {
  const list = (await store.getMeta<string[]>(KEY)) ?? [];
  if (list.includes(tag(table, id))) {
    await store.setMeta(
      KEY,
      list.filter((t) => t !== tag(table, id)),
    );
  }
}

export async function isTombstoned(store: LocalStore, table: SyncTable, id: string) {
  return ((await store.getMeta<string[]>(KEY)) ?? []).includes(tag(table, id));
}
