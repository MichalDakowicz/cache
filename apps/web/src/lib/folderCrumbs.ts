import { pathLabel, type Folder } from '@cache/core';

export interface Crumb {
  label: string;
  /** The folder this crumb opens; null is the top of the workspace. */
  to: string | null;
  /** The whole path to it, for a crumb that stands for several levels. */
  title: string;
}

/**
 * The levels above the folder in view, as the buttons before the switcher: the workspace, then the
 * folders down to the one above. A path of three or more keeps the workspace and the level just
 * above, with … between: School › … › Homework (Homework is the switcher itself).
 */
export function crumbsOf(workspaceName: string, path: Folder[]): Crumb[] {
  if (path.length === 0) return [];
  const top: Crumb = { label: workspaceName, to: null, title: workspaceName };
  const above = path.slice(0, -1);
  const crumb = (up: Folder[]): Crumb => {
    const at = up[up.length - 1];
    return { label: at?.name ?? '', to: at?.id ?? null, title: pathLabel(workspaceName, up) };
  };
  if (path.length > 2) return [top, { ...crumb(above), label: '…' }];
  return [top, ...above.map((_, i) => crumb(above.slice(0, i + 1)))];
}
