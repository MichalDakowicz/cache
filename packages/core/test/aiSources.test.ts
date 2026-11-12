import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const FN_DIR = fileURLToPath(new URL('../../../supabase/functions/ai/', import.meta.url));
const MIGRATION = fileURLToPath(
  new URL('../../../supabase/migrations/20261112120000_ai_index.sql', import.meta.url),
);

const MARKS = fileURLToPath(
  new URL('../../../supabase/migrations/20261112130000_ai_index_marks.sql', import.meta.url),
);

const SECRET_TABLES = /vault_items|vault_history|env_projects|env_files|env_entries|key_wrap/i;
const sources = readdirSync(FN_DIR)
  .filter((f) => f.endsWith('.ts'))
  .map((f) => ({ file: f, text: readFileSync(`${FN_DIR}${f}`, 'utf8') }));

describe('the ai function never sees secrets', () => {
  it('finds its own sources', () => {
    expect(sources.map((s) => s.file)).toEqual(
      expect.arrayContaining(['index.ts', 'lib.ts', 'chunk.ts', 'indexing.ts', 'search.ts']),
    );
  });

  it('names no vault or env table anywhere', () => {
    for (const s of sources) expect(s.text, s.file).not.toMatch(SECRET_TABLES);
  });

  it('the migration reads and writes only notes, docs and their own tables', () => {
    for (const file of [MIGRATION, MARKS]) {
      expect(readFileSync(file, 'utf8')).not.toMatch(SECRET_TABLES);
    }
  });

  it('runs under the caller token only and never logs content', () => {
    for (const s of sources) {
      // Only the approval store (ai_tool_pending, unit 4) uses the service role.
      if (s.file !== 'toolStore.ts') expect(s.text, s.file).not.toMatch(/SERVICE_ROLE/i);
      expect(s.text, s.file).not.toMatch(/console\.(log|info|debug|warn)/);
    }
  });
});

describe('the migration guards its objects', () => {
  const sql = readFileSync(MIGRATION, 'utf8');

  it('turns on RLS for the new table and drops the old search overload', () => {
    expect(sql).toMatch(/alter table public\.ai_settings enable row level security/);
    expect(sql).toMatch(/drop function public\.search_all\(text, int\)/);
  });

  it('makes every function security invoker and grants execute to authenticated only', () => {
    const creates = sql.match(/create function [\s\S]*?\$\$;?/g) ?? [];
    expect(creates.length).toBeGreaterThanOrEqual(7);
    for (const c of creates) expect(c).not.toMatch(/security definer/i);
    const revokes = sql.match(/revoke execute on function/g) ?? [];
    const grants = sql.match(/grant execute on function/g) ?? [];
    expect(revokes.length).toBe(grants.length);
    expect(sql).not.toMatch(/grant execute on function[^;]*\bto (anon|public)\b/);
  });
});
