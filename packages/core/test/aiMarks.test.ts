import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const read = (name: string) =>
  readFileSync(
    fileURLToPath(new URL(`../../../supabase/migrations/${name}`, import.meta.url)),
    'utf8',
  );
const sql = read('20261112130000_ai_index_marks.sql');

/** The text of `create function public.<name>` up to its closing `$$`. */
function definition(name: string): string {
  const m = new RegExp(
    `create (?:or replace )?function public\\.${name}\\([\\s\\S]*?\\$\\$;?\\s*(?=\\n--|\\ncreate|\\nrevoke|$)`,
  ).exec(sql);
  if (!m) throw new Error(`no ${name}`);
  return m[0];
}

describe('the marks migration', () => {
  it('guards ai_marks with RLS for the owner and grants like ai_settings', () => {
    expect(sql).toMatch(/alter table public\.ai_marks enable row level security/);
    expect(sql).toMatch(
      /create policy owner_all on public\.ai_marks for all to authenticated\s+using \(\(select public\.cache_is_owner\(\)\)\)\s+with check \(\(select public\.cache_is_owner\(\)\)\)/,
    );
    expect(sql).toMatch(/revoke all on public\.ai_marks from anon, public/);
    expect(sql).toMatch(
      /grant select, insert, update, delete on public\.ai_marks to authenticated/,
    );
    expect(sql).not.toMatch(/grant [^;]*(truncate|trigger|references)/i);
  });

  it('ties a mark to exactly one note or doc and cascades with it', () => {
    expect(sql).toMatch(/note_id uuid references public\.notes \(id\) on delete cascade/);
    expect(sql).toMatch(/doc_id uuid references public\.docs \(id\) on delete cascade/);
    expect(sql).toMatch(/check \(\(note_id is null\) <> \(doc_id is null\)\)/);
    expect(sql).toMatch(/unique nulls not distinct \(note_id, doc_id\)/);
    expect(sql).toMatch(/create index embeddings_note_idx on public\.embeddings \(note_id\)/);
    expect(sql).toMatch(/create index embeddings_doc_idx on public\.embeddings \(doc_id\)/);
  });

  it('makes every function security invoker with a fixed search path', () => {
    const creates = sql.match(/create (?:or replace )?function [\s\S]*?\$\$;?/g) ?? [];
    expect(creates.length).toBeGreaterThanOrEqual(9);
    for (const c of creates) {
      expect(c).not.toMatch(/security definer/i);
      expect(c).toMatch(/security invoker/);
      expect(c).toMatch(/set search_path = public/);
    }
  });

  it('revokes every function from anon and public and grants only the callable ones', () => {
    const names = [...sql.matchAll(/create (?:or replace )?function (public\.\w+)\(/g)].map(
      (m) => m[1]!,
    );
    const triggers = names.filter((n) => n.startsWith('public.ai_forget_'));
    expect(triggers).toHaveLength(2);
    for (const n of names) {
      expect(sql, n).toMatch(
        new RegExp(
          `revoke execute on function ${n.replace('.', '\\.')}\\([^)]*\\) from anon, public;`,
        ),
      );
      const granted = new RegExp(
        `grant execute on function ${n.replace('.', '\\.')}\\([^)]*\\) to authenticated;`,
      );
      if (triggers.includes(n)) expect(sql, n).not.toMatch(granted);
      else expect(sql, n).toMatch(granted);
    }
    expect(sql).not.toMatch(/grant execute on function[^;]*\bto (anon|public)\b/);
  });

  it('replaces the functions whose shape changed and reloads the schema cache', () => {
    for (const f of ['ai_stale\\(int\\)', 'ai_index_counts\\(\\)', 'ai_state\\(text, uuid\\)']) {
      expect(sql).toMatch(new RegExp(`drop function public\\.${f};`));
    }
    expect(sql.trimEnd().endsWith("notify pgrst, 'reload schema';")).toBe(true);
  });

  it('forgets a row on a text change or when it is trashed, not on every update', () => {
    for (const t of ['notes', 'docs']) {
      expect(sql).toMatch(
        new RegExp(
          `after update of title, body, trashed_at on public\\.${t}[\\s\\S]*?when \\(old\\.title is distinct from new\\.title or old\\.body is distinct from new\\.body\\s+or \\(new\\.trashed_at is not null and old\\.trashed_at is null\\)\\)`,
        ),
      );
    }
  });
});

describe('freshness agrees between SQL and the function', () => {
  it('decides emptiness only in JS: ai_state has no btrim rule and does not hash rows', () => {
    const state = definition('ai_state');
    expect(state).not.toMatch(/btrim|trim\(/i);
    expect(state).not.toMatch(/ai_source_hash/);
    expect(state).toMatch(/coalesce\(m\.failures = 0, false\)/);
    expect(state).toMatch(/m\.model = cfg\.search_model/);
  });

  it('skips rows with three failures and tries the least failed, newest first', () => {
    const stale = definition('ai_stale');
    expect(stale).toMatch(/not st\.fresh and st\.failures < 3/);
    expect(stale).toMatch(/order by st\.failures, st\.updated_at desc/);
    expect(definition('ai_index_counts')).toMatch(/not st\.fresh and st\.failures < 3/);
  });

  it('writes the mark with the pieces, resetting failures, and still refuses on a changed row', () => {
    const replace = definition('ai_replace_chunks');
    expect(replace).toMatch(/ai_lock_hash/);
    expect(replace).toMatch(/cur <> p_hash/);
    expect(replace).toMatch(/search_model/);
    expect(replace).toMatch(/delete from public\.ai_marks/);
    expect(replace).toMatch(
      /insert into public\.ai_marks \(note_id, doc_id, content_hash, model\)/,
    );
    expect(definition('ai_lock_hash')).toMatch(/trashed_at is null[\s\S]*for share/);
  });

  it('counts a failure only for the text that failed and restarts after a model change', () => {
    const failed = definition('ai_mark_failed');
    expect(failed).toMatch(/cur <> p_hash/);
    expect(failed).toMatch(/case when m\.model = mdl then m\.failures \+ 1 else 1 end/);
  });

  it('keeps the first migration out of the picture: emptiness is not mentioned anywhere new', () => {
    expect(sql).not.toMatch(/btrim/i);
  });
});

describe('the retry migration', () => {
  const retry = read('20261112140000_ai_index_retry.sql');

  it('retries parked rows after a day and leaves just-edited rows to the per-row embed', () => {
    const parked = /failures < 3 or m\.failed_at < now\(\) - interval '24 hours'/g;
    expect(retry.match(parked)).toHaveLength(2);
    expect(retry.match(/updated_at < now\(\) - interval '15 seconds'/g)).toHaveLength(2);
  });

  it('does not count a failure for a row a parallel call just indexed', () => {
    expect(retry).toMatch(/m\.content_hash = p_hash and m\.model = mdl and m\.failures = 0/);
  });

  it('stays invoker, repeats grants and reloads the schema', () => {
    expect(retry).not.toMatch(/security definer/i);
    expect(retry.match(/security invoker set search_path = public/g)).toHaveLength(3);
    expect(retry.match(/revoke execute on function/g)).toHaveLength(3);
    expect(retry.match(/grant execute on function[^;]*to authenticated/g)).toHaveLength(3);
    expect(retry.trimEnd().endsWith("notify pgrst, 'reload schema';")).toBe(true);
  });
});
