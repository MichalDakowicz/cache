import '../../styles.folders.css';
import { crumbsOf } from '../../lib/folderCrumbs';
import type { CurrentWorkspace } from '../workspaces/useCurrentWorkspace';
import { Icon } from '../../ui/Icon';
import { folderPath, nearestLive } from '@cache/core';

type Props = Pick<CurrentWorkspace, 'live' | 'current' | 'folder' | 'folders' | 'openFolder'>;

/** Inside a folder: a back arrow and the levels above as buttons, before the switcher that reads the folder. */
export function FolderCrumbs({ live, current, folder, folders, openFolder }: Props) {
  if (folder === null) return null;
  const path = folderPath(folder, folders);
  const workspace = live.find((w) => w.id === current)?.name ?? '';
  const parent = folders.find((f) => f.id === folder)?.parentId ?? null;
  return (
    <>
      <button
        type="button"
        className="icon-btn sm fold-back"
        aria-label="Back"
        onClick={() => openFolder(nearestLive(parent, folders))}
      >
        <Icon name="back" />
      </button>
      <span className="crumbs">
        {crumbsOf(workspace, path).map((c) => (
          <span className="crumb-item" key={c.to ?? 'top'}>
            <button
              type="button"
              className="crumb-up"
              title={c.title}
              data-drop={c.to === null ? `workspace:${current ?? ''}` : `folder:${c.to}`}
              onClick={() => openFolder(c.to)}
            >
              {c.label}
            </button>
            <i aria-hidden="true">›</i>
          </span>
        ))}
      </span>
    </>
  );
}
