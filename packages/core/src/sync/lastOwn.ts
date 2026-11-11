import { compareInstants } from './instant';
import type { SyncTable } from './types';

export interface BodyBase {
  updatedAt: string;
  body: string;
}

/** The server version our own latest save left behind, per row. In memory: it only bridges saves. */
export function createLastOwn() {
  const map = new Map<string, BodyBase>();
  const key = (table: SyncTable, id: string) => `${table}:${id}`;
  return {
    get: (table: SyncTable, id: string) => map.get(key(table, id)),
    set: (table: SyncTable, id: string, base: BodyBase) => void map.set(key(table, id), base),
    delete: (table: SyncTable, id: string) => void map.delete(key(table, id)),
    clear: () => map.clear(),
  };
}

export type LastOwn = ReturnType<typeof createLastOwn>;

/** The newer of the editor's base and our last landed save; on a tie ours, it knows our typing. */
export function newerBase(editor?: BodyBase, own?: BodyBase): BodyBase | undefined {
  if (!editor || !own) return editor ?? own;
  return compareInstants(own.updatedAt, editor.updatedAt) >= 0 ? own : editor;
}
