import type { PieceItem, PieceRecord } from '../../sync/pieceStore';
import { forgetChunks } from './chunks';
import type { OwnCopy } from './copy';

const REV_KEY = 'own-vec-rev';

export interface Loaded {
  rev: number;
  items: Map<string, PieceItem>;
  pieces: PieceRecord[];
}

let held: { store: OwnCopy['store']; loaded: Promise<Loaded> } | null = null;

/** Bumped after every change to the vectors, so another tab's reads notice it. */
export async function bumpRev(store: Pick<OwnCopy['store'], 'getMeta' | 'setMeta'>): Promise<void> {
  const rev = (await store.getMeta<number>(REV_KEY)) ?? 0;
  await store.setMeta(REV_KEY, rev + 1);
  held = null;
}

/** All pieces and item marks, read again only when the vectors changed. */
export async function loadVectors(store: OwnCopy['store']): Promise<Loaded> {
  const rev = (await store.getMeta<number>(REV_KEY)) ?? 0;
  if (held?.store === store) {
    const current = await held.loaded;
    if (current.rev === rev) return current;
  }
  const loaded = Promise.all([store.getPieceItems(), store.getPieces()]).then(
    ([items, pieces]): Loaded => ({
      rev,
      items: new Map(items.map((i) => [`${i.table}:${i.id}`, i])),
      pieces,
    }),
  );
  held = { store, loaded };
  loaded.catch(() => {
    if (held?.loaded === loaded) held = null;
  });
  return loaded;
}

export function forgetVectors(): void {
  held = null;
  forgetChunks();
}
