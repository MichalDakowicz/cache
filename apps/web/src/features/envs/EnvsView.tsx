import { useCallback, useEffect, useMemo, useState, type MouseEvent } from 'react';
import type { SecretSession } from '@cache/core';
import { navigate } from '../../lib/nav';
import { envsHash, envsTarget } from '../../lib/route';
import { useRoute } from '../../lib/useRoute';
import { closeContextMenu } from '../../ui/menuStore';
import { pickSelected } from '../vault/vaultSelection';
import { EnvDetail } from './EnvDetail';
import { EnvList } from './EnvList';
import { filterGroups } from './envText';
import { findFile, flatFiles, groupsOf } from './envTree';
import { clearImport, pendingImport } from './envUndoStore';
import { useEnvActions } from './useEnvActions';
import { useEnvKeys } from './useEnvKeys';
import { useEnvMenus } from './useEnvMenus';
import { useEnvPaste } from './useEnvPaste';
import { useEnvTree } from './useEnvTree';
import { useEnvUi, type Naming } from './useEnvUi';
import { useFileDrop } from './useFileDrop';

const select = (id: string | null) => navigate(envsHash(id ?? undefined));

/** The env files while secrets are open. Everything here is gone the moment they lock. */
export function EnvsView({ session }: { session: SecretSession }) {
  const { tree, loaded, reload } = useEnvTree(session);
  const routeId = envsTarget(useRoute());
  const [query, setQuery] = useState('');
  const groups = useMemo(() => groupsOf(tree), [tree]);
  const shown = useMemo(() => filterGroups(groups, query), [groups, query]);
  const selectedId = pickSelected(flatFiles(shown) as { id: string }[], routeId)?.id ?? null;
  const found = selectedId ? findFile(tree, selectedId) : undefined;
  const project = found && tree.find((p) => p.project.id === found.project.id);

  const actions = useEnvActions({ session, tree, reload, select });
  const ui = useEnvUi(selectedId);
  const openMore = useEnvMenus({ tree, fileId: selectedId, actions, ui });
  useEnvKeys(tree, actions, ui);
  useEnvPaste(selectedId, (id, text) => void actions.paste(id, text));
  const listDrop = useFileDrop((file) => {
    if (found) void actions.dropOnList(found.project.id, file);
  });
  useEffect(() => closeContextMenu, []);

  // a .env picked in Settings arrives with its name, waiting to be confirmed as a project
  const { setNaming } = ui;
  useEffect(() => {
    const waiting = pendingImport();
    if (waiting) setNaming({ kind: 'project', name: waiting.name });
  }, [setNaming]);

  const name = async (naming: Naming, text: string): Promise<boolean> => {
    const clean = text.trim();
    if (!clean) return false;
    const ok =
      naming.kind === 'project'
        ? await actions.createProject(clean, pendingImport()?.text)
        : await actions.createFile(naming.projectId, clean);
    if (ok) {
      clearImport();
      setNaming(null);
    }
    return ok;
  };
  const cancelName = useCallback(() => {
    clearImport();
    setNaming(null);
  }, [setNaming]);

  const more = (e: MouseEvent<HTMLButtonElement>) => openMore(e);

  return (
    <div className="vault envs">
      <div className="split">
        <div {...listDrop.handlers}>
          <EnvList
            groups={shown}
            selectedId={selectedId}
            loaded={loaded}
            query={query}
            naming={ui.naming}
            onQuery={setQuery}
            onSelect={select}
            onNewProject={() => setNaming({ kind: 'project', name: '' })}
            onName={name}
            onCancelName={cancelName}
          />
        </div>
        {found && project && (
          <EnvDetail
            key={found.view.file.id}
            project={project}
            view={found.view}
            actions={actions}
            ui={ui}
            onMore={more}
          />
        )}
      </div>
    </div>
  );
}
