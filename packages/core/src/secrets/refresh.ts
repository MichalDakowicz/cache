import { getClient } from '../auth';
import { mirrorTable, type Parent, type Scope, type SecretTable } from './copy';
import { columns } from './rows';

type Row = Record<string, unknown> & { id: string };
type List = { scope: Scope; parent?: Parent };

/** Every row of a table, page by page (the server caps a page); null when a page did not come. */
async function readAll(table: SecretTable): Promise<Row[] | null> {
  const rows: Row[] = [];
  for (;;) {
    const result = await getClient()
      .from(table)
      .select(columns(table))
      .order('id')
      .range(rows.length, rows.length + 999);
    if (result.error) return null;
    const page = result.data as unknown as Row[];
    if (!page.length) return rows;
    rows.push(...page);
  }
}

const BOTH: List[] = [{ scope: 'live' }, { scope: 'trashed' }];
const under = (column: string, rows: Row[], scopes: List[]): List[] =>
  rows.flatMap((r) => scopes.map((s) => ({ ...s, parent: { column, id: r.id } })));

/**
 * Brings the device's copy of every secrets table up to date, as ciphertext: no key is needed and
 * nothing is opened. What makes logins and env values readable offline on a device that never
 * showed them. Never throws; without a session or an answer the copy stays as it is.
 */
export async function refreshSecretsCopy(): Promise<void> {
  try {
    // without a session the server answers with empty lists, which would empty the copy
    if (!(await getClient().auth.getSession()).data.session) return;
    const [items, history, projects, files, entries] = await Promise.all([
      readAll('vault_items'),
      readAll('vault_history'),
      readAll('env_projects'),
      readAll('env_files'),
      readAll('env_entries'),
    ]);
    // a parent list that did not come would leave its children's lists unknown: all or nothing
    if (!items || !history || !projects || !files || !entries) return;
    await mirrorTable('vault_items', items, BOTH);
    await mirrorTable('vault_history', history, under('item_id', items, [{ scope: 'live' }]));
    await mirrorTable('env_projects', projects, BOTH);
    await mirrorTable('env_files', files, under('project_id', projects, BOTH));
    await mirrorTable('env_entries', entries, under('file_id', files, [{ scope: 'live' }]));
  } catch {
    // offline or signed out: the copy stays as it is
  }
}
