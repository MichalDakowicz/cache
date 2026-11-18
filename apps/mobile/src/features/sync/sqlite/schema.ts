import type { Query } from './driver';

const VERSION = 1;

const TABLES = [
  'CREATE TABLE rows (tbl TEXT NOT NULL, id TEXT NOT NULL, json TEXT NOT NULL, PRIMARY KEY (tbl, id))',
  'CREATE TABLE queue (seq INTEGER PRIMARY KEY AUTOINCREMENT, json TEXT NOT NULL)',
  'CREATE TABLE conflicts (tbl TEXT NOT NULL, id TEXT NOT NULL, json TEXT NOT NULL, PRIMARY KEY (tbl, id))',
  'CREATE TABLE meta (key TEXT PRIMARY KEY, json TEXT NOT NULL)',
  'CREATE TABLE secret_rows (tbl TEXT NOT NULL, id TEXT NOT NULL, json TEXT NOT NULL, PRIMARY KEY (tbl, id))',
  'CREATE TABLE key_wrap (id INTEGER PRIMARY KEY CHECK (id = 1), json TEXT NOT NULL)',
  `CREATE TABLE pieces (tbl TEXT NOT NULL, id TEXT NOT NULL, chunk INTEGER NOT NULL,
     heading TEXT NOT NULL, content TEXT NOT NULL, vector BLOB NOT NULL, PRIMARY KEY (tbl, id, chunk))`,
  'CREATE TABLE piece_items (tbl TEXT NOT NULL, id TEXT NOT NULL, json TEXT NOT NULL, PRIMARY KEY (tbl, id))',
];

/** Every table, for a wipe. */
export const ALL_TABLES = [
  'rows',
  'queue',
  'conflicts',
  'meta',
  'secret_rows',
  'key_wrap',
  'pieces',
  'piece_items',
];

/** Creates the tables on a new file; a file from a newer build is refused rather than misread. */
export async function migrate(db: Query): Promise<void> {
  const found = await db.getFirst<{ user_version: number }>('PRAGMA user_version');
  const version = found?.user_version ?? 0;
  if (version > VERSION) throw new Error('The local copy is from a newer version');
  if (version === VERSION) return;
  await db.exec('BEGIN IMMEDIATE');
  try {
    for (const sql of TABLES) await db.exec(sql);
    await db.exec(`PRAGMA user_version = ${VERSION}`);
    await db.exec('COMMIT');
  } catch (e) {
    await db.exec('ROLLBACK').catch(() => undefined);
    throw e;
  }
}
