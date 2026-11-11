import type { SupabaseClient } from '@supabase/supabase-js';
import { extractTags } from './text';

function check(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

/** Makes note_tags match the #tags in `body`, creating tags that do not exist yet. */
export async function syncTags(client: SupabaseClient, noteId: string, body: string) {
  const wanted = extractTags(body);
  const have = await client.from('note_tags').select('tag_id, tags(name)').eq('note_id', noteId);
  check(have.error);
  const rows = (have.data ?? []) as unknown as { tag_id: string; tags: { name: string } | null }[];
  const haveNames = new Set(rows.flatMap((r) => (r.tags ? [r.tags.name] : [])));

  const stale = rows.filter((r) => r.tags && !wanted.includes(r.tags.name)).map((r) => r.tag_id);
  if (stale.length) {
    check(
      (await client.from('note_tags').delete().eq('note_id', noteId).in('tag_id', stale)).error,
    );
  }

  const added = wanted.filter((n) => !haveNames.has(n));
  if (!added.length) return;
  // existing tags are left alone: updating them would announce a change of every tag to every tab
  check(
    (
      await client.from('tags').upsert(
        added.map((name) => ({ name })),
        { onConflict: 'name', ignoreDuplicates: true },
      )
    ).error,
  );
  const tags = await client.from('tags').select('id').in('name', added);
  check(tags.error);
  const links = ((tags.data ?? []) as { id: string }[]).map((t) => ({
    note_id: noteId,
    tag_id: t.id,
  }));
  check((await client.from('note_tags').upsert(links, { onConflict: 'note_id,tag_id' })).error);
}
