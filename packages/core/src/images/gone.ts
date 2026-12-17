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
  /**
   * Image rows the server marked gone (parent deleted, or out of every body for 30 days) before
   * `before` (ISO): within the grace the server can still bring one back.
   */
  listGone: (before: string) => Promise<GoneImage[]>;
  storage: ImageStorage;
  deleteRows: (ids: string[]) => Promise<void>;
}

const PAGE = 100;
/**
 * How long a gone image waits before its files go: the server's 7-day revive window (and delete
 * policy), plus a day so a clock running ahead never takes files the server can still bring back.
 */
export const GONE_GRACE_DAYS = 8;
const DAY_MS = 86_400_000;

const supabaseGone = (): GoneDeps => ({
  ownerId: async () => (await getClient().auth.getSession()).data.session?.user.id ?? null,
  listGone: async (before) =>
    check(
      await getClient()
        .from('images')
        .select('id, mime, original_mime')
        .lt('gone_at', before)
        .limit(PAGE),
    ) as GoneImage[],
  storage: createSupabaseImageStorage(),
  deleteRows: async (ids) => {
    check(await getClient().from('images').delete().in('id', ids));
  },
});

/**
 * Removes the files of images gone for longer than the grace, then their rows: a row only goes
 * once its files are gone, so a failure halfway is picked up by the next sweep. Within the grace
 * the server revives a gone image whose token comes back (a recreated note, a resolved conflict).
 * Returns how many images went.
 */
export async function sweepGoneImages(
  d: GoneDeps = supabaseGone(),
  now = new Date(),
): Promise<number> {
  const owner = await d.ownerId();
  if (!owner) return 0;
  const before = new Date(now.getTime() - GONE_GRACE_DAYS * DAY_MS).toISOString();
  let swept = 0;
  const seen = new Set<string>();
  for (;;) {
    // a row listed again was not deleted: stop rather than loop
    const gone = (await d.listGone(before)).filter((g) => !seen.has(g.id));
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
