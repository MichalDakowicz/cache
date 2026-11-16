import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import type { SecretSession } from '@cache/core';
import { toast } from '../../lib/toast';
import { navigate, replaceHash } from '../../lib/nav';
import { envsHash, envsTarget } from '../../lib/route';
import { usePhone } from '../../lib/useMedia';
import { useRoute } from '../../lib/useRoute';
import { closeContextMenu } from '../../ui/menuStore';
import { holdEnvFile } from '../import/envImport';
import { usePhonePane } from '../vault/usePhonePane';
import { pickSelected } from '../vault/vaultSelection';
import { EnvDetail } from './EnvDetail';
import { EnvList } from './EnvList';
import { filterGroups } from './envText';
import { UNREADABLE } from './envMergeActions';
import { dropProjectId, findFile, flatFiles, groupsOf } from './envTree';
import { clearImport, pendingImport, type PendingImport } from './envUndoStore';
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
  const { tree, loaded, reload, reloadFile } = useEnvTree(session);
  const routeId = envsTarget(useRoute());
  const [query, setQuery] = useState('');
  const groups = useMemo(() => groupsOf(tree), [tree]);
  const shown = useMemo(() => filterGroups(groups, query), [groups, query]);
  const selectedId = pickSelected(flatFiles(shown) as { id: string }[], routeId)?.id ?? null;
  const found = selectedId ? findFile(tree, selectedId) : undefined;
  const project = found && tree.find((p) => p.project.id === found.project.id);

  // trashing the open file shows its neighbour, except on a phone, which goes back to the list
  const phone = usePhone();
  const leave = phone ? () => replaceHash(envsHash()) : select;
  const actions = useEnvActions({ session, tree, reload, reloadFile, selectedId, select, leave });
  const ui = useEnvUi(selectedId);
  const root = useRef<HTMLDivElement>(null);
  // on a phone the list and the open file take turns; the first file nobody opened is not "open"
  const { pane, back, listOnly } = usePhonePane({
    open: routeId !== null && selectedId !== null,
    openId: selectedId,
    listHash: envsHash(),
    host: root,
  });
  const openMore = useEnvMenus({ tree, fileId: selectedId, actions, ui });
  useEnvKeys(tree, actions, ui);
  // a paste lands in the file in view, never in one the phone's list is hiding
  useEnvPaste(listOnly ? null : selectedId, (id, text) => void actions.paste(id, text));
  const { setNaming } = ui;
  // a .env picked in Settings (or dropped with no project to take it) waits here for a project name
  const [imported, setImported] = useState<PendingImport | null>(pendingImport);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      clearImport();
    };
  }, []);
  useEffect(() => closeContextMenu, []);
  const first = useRef(imported);
  useEffect(() => {
    if (first.current) setNaming({ kind: 'project', name: first.current.name, withImport: true });
  }, [setNaming]);

  const dropImport = useCallback(() => {
    clearImport();
    setImported(null);
  }, []);

  const holdDropped = async (file: File) => {
    const held = await holdEnvFile(file, session);
    if (!mounted.current) return clearImport();
    if (held === 'unreadable') return toast(UNREADABLE);
    const waiting = pendingImport();
    if (held !== 'held' || !waiting) return;
    setImported(waiting);
    setNaming({ kind: 'project', name: waiting.name, withImport: true });
  };

  const listDrop = useFileDrop((file, target) => {
    const at = target instanceof Element ? target.closest<HTMLElement>('[data-project]') : null;
    const projectId = dropProjectId(tree, at?.dataset.project, found?.project.id);
    if (projectId) void actions.dropOnList(projectId, file);
    else void holdDropped(file);
  });

  const name = async (naming: Naming, text: string): Promise<boolean> => {
    const clean = text.trim();
    if (!clean) return false;
    const held = naming.kind === 'project' && naming.withImport ? imported : null;
    const ok =
      naming.kind === 'project'
        ? await actions.createProject(clean, held?.text, held?.fileName)
        : await actions.createFile(naming.projectId, clean);
    if (ok) {
      dropImport();
      setNaming(null);
    }
    return ok;
  };
  const cancelName = useCallback(() => {
    dropImport();
    setNaming(null);
  }, [dropImport, setNaming]);

  const more = (e: MouseEvent<HTMLButtonElement>) => openMore(e);

  return (
    <div className="vault envs" ref={root}>
      <div className="split" data-pane={pane}>
        <div className="pane-list" {...listDrop.handlers}>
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
            onBack={back}
          />
        )}
      </div>
    </div>
  );
}
