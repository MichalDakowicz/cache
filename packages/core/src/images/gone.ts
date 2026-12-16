import { getClient } from '../auth';
import { check } from '../request';
import { imagePath } from './limits';
import { createSupabaseImageStorage, type ImageStorage } from './storage';

export interface GoneImage {
  id: string;
  mime: string;
  original_mime: string;
}

export interface GoneDeps {
  ownerId: () => Promise<string | null>;
  /** Image rows the server marked gone (parent deleted, or out of its body for 30 days). */
  listGone: () => Promise<GoneImage[]>;
  storage: ImageStorage;
  deleteRows: (ids: string[]) => Promise<void>;
}

const PAGE = 100;

const supabaseGone = (): GoneDeps => ({
  ownerId: async () => (await getClient().auth.getSession()).data.session?.user.id ?? null,
  listGone: async () =>
    check(
      await getClient()
        .from('images')
        .select('id, mime, original_mime')
        .not('gone_at', 'is', null)
        .limit(PAGE),
    ) as GoneImage[],
  storage: createSupabaseImageStorage(),
  deleteRows: async (ids) => {
    check(await getClient().from('images').delete().in('id', ids));
  },
});

/**
 * Removes the files of gone images, then their rows: a row only goes once its files are gone, so
 * a failure halfway is picked up by the next sweep. Returns how many images went.
 */
export async function sweepGoneImages(d: GoneDeps = supabaseGone()): Promise<number> {
  const owner = await d.ownerId();
  if (!owner) return 0;
  let swept = 0;
  const seen = new Set<string>();
  for (;;) {
    // a row listed again was not deleted: stop rather than loop
    const gone = (await d.listGone()).filter((g) => !seen.has(g.id));
    if (!gone.length) return swept;
    for (const g of gone) seen.add(g.id);
    await d.storage.remove(
      gone.flatMap((g) => [
        imagePath(owner, g.id, 'display', g.mime),
        imagePath(owner, g.id, 'original', g.original_mime),
      ]),
    );
    await d.deleteRows(gone.map((g) => g.id));
    swept += gone.length;
    if (gone.length < PAGE) return swept;
  }
}
