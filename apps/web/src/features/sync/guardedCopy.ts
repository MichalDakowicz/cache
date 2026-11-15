import type { OwnCopy, SecretsCopy } from '@cache/core';

/**
 * The secrets copy as one wipe epoch sees it: once that epoch is over (a sign-out wiped the copy,
 * or sync started again on a new one) its writes are dropped, so a write that was already on its
 * way cannot put ciphertext or a wrapped key into a copy that is gone.
 */
export function guardedCopy(store: SecretsCopy, live: () => boolean): SecretsCopy {
  const ifLive = async (write: () => Promise<void>): Promise<void> => {
    if (live()) await write();
  };
  return {
    getSecretRows: (table) => store.getSecretRows(table),
    writeSecretRows: (table, put, removeIds) =>
      ifLive(() => store.writeSecretRows(table, put, removeIds)),
    getKeyWrap: () => store.getKeyWrap(),
    setKeyWrap: (wrap) => ifLive(() => store.setKeyWrap(wrap)),
    getMeta: (key) => store.getMeta(key),
    setMeta: (key, value) => ifLive(() => store.setMeta(key, value)),
  };
}

/**
 * The guarded vector store, made once per wipe epoch: readers key their in-memory cache on the
 * store they were handed, so a new wrapper per call would never hit it.
 */
export function vectorsGuard(): (
  store: OwnCopy['store'],
  epoch: number,
  live: () => boolean,
) => OwnCopy['store'] {
  let held: { store: OwnCopy['store']; epoch: number; guarded: OwnCopy['store'] } | null = null;
  return (store, epoch, live) => {
    if (held?.store !== store || held.epoch !== epoch) {
      held = { store, epoch, guarded: guardedVectors(store, live) };
    }
    return held.guarded;
  };
}

/** The vector store as one wipe epoch sees it: writes after the epoch is over are dropped. */
function guardedVectors(store: OwnCopy['store'], live: () => boolean): OwnCopy['store'] {
  const ifLive = async (write: () => Promise<void>): Promise<void> => {
    if (live()) await write();
  };
  return {
    getPieceItems: () => store.getPieceItems(),
    getPieces: () => store.getPieces(),
    writePieces: (table, id, item, pieces) =>
      ifLive(() => store.writePieces(table, id, item, pieces)),
    clearPieces: () => ifLive(() => store.clearPieces()),
    getMeta: (key) => store.getMeta(key),
    setMeta: (key, value) => ifLive(() => store.setMeta(key, value)),
  };
}
