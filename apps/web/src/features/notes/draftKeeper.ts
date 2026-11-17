import { settleKeptDraft, type KeeperDeps } from '@cache/core';
import { clearDraft, readDraft, type DraftKind } from '../docs/draft';

export type DraftKeeperDeps = KeeperDeps;

/** A text that reached the local queue no longer needs its draft (see `settleKeptDraft`). */
export function settleDraft(
  deps: DraftKeeperDeps,
  kind: DraftKind,
  id: string,
  body: string,
): void {
  settleKeptDraft(
    deps,
    `${kind}:${id}`,
    () => readDraft(kind, id)?.body === body,
    () => clearDraft(kind, id),
  );
}
