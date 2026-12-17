import { withDescendants } from './tree';
import { settleFolderRow } from './settle';
import type { Folder } from './model';

/**
 * The test a local search or question runs on each row (snake_case, as the copy holds it): a null
 * folder keeps everything, else the rows in that folder or any folder below it, as a delete that
 * has not come back from the server yet already left them.
 */
export function folderFilter(
  folder: string | null | undefined,
  folders: Folder[],
): (row: Record<string, unknown>) => boolean {
  if (folder === null || folder === undefined) return () => true;
  const inside = withDescendants(folder, folders);
  return (row) => {
    const id = settleFolderRow(row, folders).folder_id;
    return typeof id === 'string' && inside.has(id);
  };
}
