import type { LocalStore } from './localStore';

/**
 * A workspace the server refused to make never exists: notes and docs queued into it go to Main
 * instead (null when Main is not here yet, which the server reads as Main). A refusal they got
 * because the workspace was missing is lifted, so they are sent again.
 */
export async function rehome(store: LocalStore, refused: string): Promise<void> {
  const main = (await store.getRows('workspaces')).find((w) => w.is_main === true)?.id ?? null;
  await store.mutateQueue((queue) => ({
    put: queue
      .filter((q) => q.table !== 'workspaces' && q.patch.workspace_id === refused)
      .map(({ state, ...q }) => ({
        ...q,
        ...(state === 'parked-conflict' && { state }),
        patch: { ...q.patch, workspace_id: main },
      })),
  }));
}
