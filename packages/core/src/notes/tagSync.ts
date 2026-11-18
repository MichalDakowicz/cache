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

const NAMES_PER_READ = 100;
const LINKS_PER_WRITE = 500;

/**
 * Tags for notes that were only just inserted. They have no links yet, so nothing is read or
 * removed: one write of the tags, a read of their ids and the links, whatever the number of notes.
 */
export async function syncTagsOfNew(client: SupabaseClient, items: { id: string; body: string }[]) {
  const wanted = items
    .map(({ id, body }) => ({ id, names: extractTags(body) }))
    .filter((w) => w.names.length);
  const names = [...new Set(wanted.flatMap((w) => w.names))];
  if (!names.length) return;
  // existing tags are left alone, as in syncTags
  check(
    (
      await client.from('tags').upsert(
        names.map((name) => ({ name })),
        { onConflict: 'name', ignoreDuplicates: true },
      )
    ).error,
  );
  const ids = new Map<string, string>();
  for (let i = 0; i < names.length; i += NAMES_PER_READ) {
    const read = await client
      .from('tags')
      .select('id, name')
      .in('name', names.slice(i, i + NAMES_PER_READ));
    check(read.error);
    for (const t of (read.data ?? []) as { id: string; name: string }[]) ids.set(t.name, t.id);
  }
  const links = wanted.flatMap((w) =>
    w.names.flatMap((name) => {
      const tag_id = ids.get(name);
      return tag_id ? [{ note_id: w.id, tag_id }] : [];
    }),
  );
  for (let i = 0; i < links.length; i += LINKS_PER_WRITE) {
    const batch = links.slice(i, i + LINKS_PER_WRITE);
    check((await client.from('note_tags').upsert(batch, { onConflict: 'note_id,tag_id' })).error);
  }
}
