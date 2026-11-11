import { isMasked, type DotenvEntry } from '@cache/core';
import { item, type MenuItem } from '../../ui/menuStore';
import type { EnvActions } from './useEnvActions';

const SEPARATOR: MenuItem = { kind: 'separator' };

/** What a menu can ask the screen to do that is not an action on the data. */
export interface EnvMenuUi {
  toggleShow: (id: string) => void;
  renameKey: (id: string) => void;
}

/**
 * The menu on a key line, as drawn. The items carry the line's id only: what they act on is
 * looked up when one is chosen, and only while secrets are open, so a menu left in memory never
 * holds a value.
 */
export function lineMenu(
  id: string,
  entry: Pick<DotenvEntry, 'key' | 'value' | 'masked'>,
  revealed: boolean,
  actions: EnvActions,
  ui: EnvMenuUi,
): MenuItem[] {
  return [
    { kind: 'head', text: entry.key },
    ...(entry.value
      ? [item('copy', 'Copy value', 'Ctrl C', () => actions.copyValue(id, 'menu'))]
      : []),
    item('env', 'Copy as KEY=value', undefined, () => actions.copyLine(id)),
    ...(isMasked(entry) && entry.value
      ? [
          item(revealed ? 'eye-off' : 'eye', revealed ? 'Hide value' : 'Show value', 'Space', () =>
            ui.toggleShow(id),
          ),
        ]
      : []),
    item('edit', 'Rename key', 'F2', () => ui.renameKey(id)),
    SEPARATOR,
    item('trash', 'Delete', 'Del', () => actions.remove(id), true),
  ];
}

export interface MoreHandlers {
  newFile: () => void;
  renameFile: () => void;
  renameProject: () => void;
  deleteFile: () => void;
  deleteProject: () => void;
  toggleExample: () => void;
}

/** The file header's More menu. Checking against `.env.example` is only offered when there is one. */
export function moreMenu(hasExample: boolean, on: MoreHandlers): MenuItem[] {
  return [
    item('plus', 'New file', undefined, on.newFile),
    item('edit', 'Rename file', undefined, on.renameFile),
    item('edit', 'Rename project', undefined, on.renameProject),
    ...(hasExample
      ? [SEPARATOR, item('env', 'Check against .env.example', undefined, on.toggleExample)]
      : []),
    SEPARATOR,
    item('trash', 'Delete file', undefined, on.deleteFile, true),
    item('trash', 'Delete project', undefined, on.deleteProject, true),
  ];
}
