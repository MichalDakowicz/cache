import type { SecretsCopy } from '@cache/core';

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
