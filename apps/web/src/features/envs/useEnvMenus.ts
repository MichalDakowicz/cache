import { useCallback, useEffect, useRef, type MouseEvent } from 'react';
import { ENV_MENU, openContextMenu, registerContextMenu } from '../../ui/menuStore';
import { exampleFile } from './envMarkers';
import { lineMenu, moreMenu } from './envMenu';
import { findEntry, findFile, type EnvTree } from '@cache/core';
import type { EnvActions } from './useEnvActions';
import type { EnvUi } from './useEnvUi';

interface Options {
  tree: EnvTree;
  fileId: string | null;
  actions: EnvActions;
  ui: EnvUi;
}

/** Right-click on a key line opens its menu; the file's More button opens its own. */
export function useEnvMenus(options: Options) {
  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  });

  useEffect(
    () =>
      registerContextMenu(ENV_MENU, (el) => {
        const { tree, actions, ui } = latest.current;
        const id = el.dataset.id ?? '';
        const found = findEntry(tree, id);
        if (!found || found.entry.type !== 'entry') return [];
        const menuUi = {
          toggleShow: ui.toggleShow,
          renameKey: (entryId: string) => ui.edit(entryId, 'key'),
        };
        return lineMenu(id, found.entry, ui.revealed.has(id), actions, menuUi);
      }),
    [],
  );

  return useCallback((e: MouseEvent<HTMLElement>) => {
    const { tree, fileId: id, actions, ui } = latest.current;
    const found = id ? findFile(tree, id) : undefined;
    if (!id || !found) return;
    const { project, view } = found;
    const siblings = tree.find((p) => p.project.id === project.id)?.files.map((f) => f.file) ?? [];
    const box = e.currentTarget.getBoundingClientRect();
    const items = moreMenu(exampleFile(siblings, id) !== null, {
      newFile: () => ui.setNaming({ kind: 'file', projectId: project.id }),
      renameFile: () => ui.setHeader('file'),
      renameProject: () => ui.setHeader('project'),
      deleteFile: () => actions.trashFile(view.file.id),
      deleteProject: () => actions.trashProject(project.id),
      toggleExample: ui.toggleExample,
    });
    openContextMenu(items, box.left, box.bottom + 4, ENV_MENU);
  }, []);
}
