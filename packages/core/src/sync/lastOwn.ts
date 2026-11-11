import { compareInstants } from './instant';
import type { LocalStore } from './localStore';
import type { SyncTable } from './types';

export interface BodyBase {
  updatedAt: string;
  body: string;
}

const PREFIX = 'lastOwn';
const STALE_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * The server version this engine's own latest save left behind, per row. It lives in the store's
 * meta (keyed by origin, so tabs never read each other's) and bridges saves across a reload.
 */
export function createLastOwn(store: LocalStore, origin: string, now: () => Date) {
  const key = (table: SyncTable, id: string, who = origin) => `${PREFIX}:${who}:${table}:${id}`;
  const seen = (who = origin) => `${PREFIX}Seen:${who}`;
  return {
    get: (table: SyncTable, id: string) => store.getMeta<BodyBase>(key(table, id)),
    /** `who` is the origin that queued the saved op, which may not be the engine that pushed it. */
    async set(table: SyncTable, id: string, base: BodyBase, who = origin) {
      // the liveness stamp first, so a prune never sees an entry of a live origin without it
      await store.setMeta(seen(who), now().toISOString());
      await store.setMeta(key(table, id, who), base);
    },
    delete: (table: SyncTable, id: string) => store.deleteMeta(key(table, id)),
    /** Marks this origin alive and forgets the origins not seen for a week (closed tabs leave entries behind). */
    async prune() {
      await store.setMeta(seen(), now().toISOString());
      const cutoff = now().getTime() - STALE_MS;
      const stale = new Set<string>();
      const alive = new Set<string>();
      for (const k of await store.metaKeys(PREFIX)) {
        const [head, other] = k.split(':');
        if (other === undefined || other === origin) continue;
        if (head === `${PREFIX}Seen`) {
          const at = Date.parse((await store.getMeta<string>(k)) ?? '');
          (Number.isNaN(at) || at < cutoff ? stale : alive).add(other);
        }
      }
      for (const k of await store.metaKeys(PREFIX)) {
        const other = k.split(':')[1];
        if (other === undefined || other === origin || alive.has(other)) continue;
        // an origin with entries but no last-seen record is as dead as a stale one
        if (stale.has(other) || !(await store.getMeta<string>(`${PREFIX}Seen:${other}`))) {
          await store.deleteMeta(k);
        }
      }
    },
  };
}

export type LastOwn = ReturnType<typeof createLastOwn>;

/** The newer of the editor's base and our last landed save; on a tie ours, it knows our typing. */
export function newerBase(editor?: BodyBase, own?: BodyBase): BodyBase | undefined {
  if (!editor || !own) return editor ?? own;
  return compareInstants(own.updatedAt, editor.updatedAt) >= 0 ? own : editor;
}
