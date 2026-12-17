import { effectiveScope, scopePlace, type ScopeChoice } from '../workspaces/scope';
import type { Workspace } from '../workspaces/model';
import type { Folder } from './model';
import type { Place } from './place';
import { nearestLive } from './settle';

/** Where the remembered place stands: a deleted folder reads as the nearest one above it. */
export const remembered = (
  workspace: string | null,
  folder: string | null,
  folders: Folder[],
): Place => ({
  workspace,
  folder: nearestLive(folder, folders),
});

/**
 * What the palette's control shows and what its request targets, both from the one place that is
 * resolved here, against the one list of folders the screen has: no moment where the control says
 * "This folder" and the request goes to its parent. While that place is not known yet (`place`
 * undefined) nothing is searched, and the control shows what was chosen. `inFolder`: a folder is
 * open, so "This folder" is a choice.
 */
export function pickScope(
  stored: ScopeChoice,
  at: Place,
  all: Workspace[],
  folders: Folder[],
  settled: boolean,
  openFolder: string | null,
) {
  const place = scopePlace(
    stored,
    remembered(at.workspace, at.folder, folders),
    all,
    folders,
    settled,
  );
  const live = all.filter((w) => w.deletedAt === null).length;
  const choice: ScopeChoice = place
    ? place.folder !== null
      ? 'folder'
      : place.workspace === null
        ? 'all'
        : 'this'
    : effectiveScope(stored, live, openFolder);
  return { choice, place };
}
