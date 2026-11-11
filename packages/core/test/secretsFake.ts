type Row = Record<string, unknown>;
type Result = {
  data: unknown;
  error: { message: string; code?: string } | null;
  status?: number;
};

/** In-memory stand-in for the Supabase tables; records every payload ever sent to it. */
export class FakeDb {
  tables = new Map<string, Row[]>();
  sent: string[] = [];
  /** tables that received an update, in order */
  updated: string[] = [];
  /** every order() call of every query, as `table.column:asc|desc` */
  orders: string[] = [];
  /** every password handed to auth.updateUser, in order */
  authUpdates: string[] = [];
  /** updates to these tables fail */
  failUpdates = new Set<string>();
  /** auth.updateUser calls with these 1-based numbers fail */
  failAuthCalls = new Set<number>();
  /** auth.updateUser calls (1-based) that fail with this error, or throw it when marked */
  authFailures = new Map<number, { error: unknown; thrown?: boolean }>();
  /** deletes on these tables fail */
  failDeletes = new Set<string>();
  /** updates to these tables match no row */
  noMatchUpdates = new Set<string>();
  /** the next select on these tables comes back empty, as if another tab had not written yet */
  hideNextSelect = new Set<string>();
  /** every request fails the way a fetch that never left the device does (status 0) */
  offline = false;
  private n = 0;

  rows(table: string): Row[] {
    if (!this.tables.has(table)) this.tables.set(table, []);
    return this.tables.get(table)!;
  }

  auth = {
    updateUser: async ({ password }: { password: string }) => {
      this.authUpdates.push(password);
      const custom = this.authFailures.get(this.authUpdates.length);
      if (custom?.thrown) throw custom.error;
      if (custom) return { data: {}, error: custom.error };
      const error = this.failAuthCalls.has(this.authUpdates.length) ? { message: 'down' } : null;
      return { data: {}, error };
    },
  };

  from(table: string) {
    return new Query(this, table);
  }

  nextId() {
    return `id-${++this.n}`;
  }
}

class Query implements PromiseLike<Result> {
  private op: 'select' | 'insert' | 'update' | 'delete' = 'select';
  private payload: Row | Row[] = {};
  private filters: ((r: Row) => boolean)[] = [];
  private wantRows = false;
  private newestFirst = false;
  private max = Infinity;
  private mode: 'many' | 'single' | 'maybe' = 'many';

  constructor(
    private db: FakeDb,
    private table: string,
  ) {}

  select() {
    if (this.op !== 'select') this.wantRows = true;
    return this;
  }
  order(col?: string, opts?: { ascending?: boolean }) {
    this.newestFirst = opts?.ascending === false;
    this.db.orders.push(`${this.table}.${col}:${this.newestFirst ? 'desc' : 'asc'}`);
    return this;
  }
  limit(n: number) {
    this.max = n;
    return this;
  }
  eq(col: string, value: unknown) {
    this.filters.push((r) => r[col] === value);
    return this;
  }
  is(col: string, value: null) {
    this.filters.push((r) => (r[col] ?? null) === value);
    return this;
  }
  not(col: string, _op: string, value: null) {
    this.filters.push((r) => (r[col] ?? null) !== value);
    return this;
  }
  in(col: string, values: unknown[]) {
    this.filters.push((r) => values.includes(r[col]));
    return this;
  }
  insert(p: Row | Row[]) {
    this.op = 'insert';
    this.payload = p;
    this.db.sent.push(JSON.stringify(p));
    return this;
  }
  update(p: Row) {
    this.op = 'update';
    this.payload = p;
    this.db.sent.push(JSON.stringify(p));
    return this;
  }
  delete() {
    this.op = 'delete';
    return this;
  }
  single() {
    this.mode = 'single';
    return this;
  }
  maybeSingle() {
    this.mode = 'maybe';
    return this;
  }

  private match(r: Row) {
    return this.filters.every((f) => f(r));
  }

  private run(): Result {
    if (this.db.offline) {
      return { data: null, error: { message: 'TypeError: Failed to fetch' }, status: 0 };
    }
    const rows = this.db.rows(this.table);
    let out: Row[] = [];
    if (this.op === 'insert') {
      const incoming = Array.isArray(this.payload) ? this.payload : [this.payload];
      for (const r of incoming) {
        if (this.table === 'key_wrap' && rows.length) {
          return { data: null, error: { message: 'duplicate key', code: '23505' } };
        }
        const now = new Date().toISOString();
        const row = { id: this.db.nextId(), created_at: now, updated_at: now, ...r };
        rows.push(row);
        out.push(row);
      }
    } else if (this.op === 'update') {
      this.db.updated.push(this.table);
      if (this.db.failUpdates.has(this.table)) return { data: null, error: { message: 'down' } };
      out = this.db.noMatchUpdates.has(this.table) ? [] : rows.filter((r) => this.match(r));
      for (const r of out) Object.assign(r, this.payload, { updated_at: new Date().toISOString() });
    } else if (this.op === 'delete') {
      if (this.db.failDeletes.has(this.table)) return { data: null, error: { message: 'down' } };
      const keep = rows.filter((r) => !this.match(r));
      this.db.tables.set(this.table, keep);
      this.cascade(rows.filter((r) => this.match(r)));
    } else {
      out = this.db.hideNextSelect.delete(this.table) ? [] : rows.filter((r) => this.match(r));
      if (this.newestFirst) out = [...out].reverse();
      out = out.slice(0, this.max);
    }
    if (this.op === 'delete' || (this.op !== 'select' && !this.wantRows)) {
      return { data: null, error: null };
    }
    if (this.mode === 'many') return { data: out, error: null };
    if (this.mode === 'single' && out.length !== 1) {
      return { data: null, error: { message: 'expected one row' } };
    }
    return { data: out[0] ?? null, error: null };
  }

  private cascade(gone: Row[]) {
    const children: Record<string, [string, string]> = {
      vault_items: ['vault_history', 'item_id'],
      env_projects: ['env_files', 'project_id'],
      env_files: ['env_entries', 'file_id'],
    };
    const link = children[this.table];
    if (!link) return;
    for (const g of gone) {
      const sub = new Query(this.db, link[0]).eq(link[1], g.id).delete();
      sub.run();
    }
  }

  then<A, B>(
    ok?: ((v: Result) => A | PromiseLike<A>) | null,
    err?: ((e: unknown) => B | PromiseLike<B>) | null,
  ): PromiseLike<A | B> {
    return Promise.resolve()
      .then(() => this.run())
      .then(ok, err);
  }
}
