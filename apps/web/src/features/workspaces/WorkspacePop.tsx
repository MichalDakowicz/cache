import { useEffect, useRef, type KeyboardEvent } from 'react';
import type { Workspace } from '@cache/core';
import '../../styles.vault.pop.css';
import '../../styles.ask.pop.css';
import { workspaceMenu } from '../../lib/workspaceMenus';
import { Icon } from '../../ui/Icon';
import { registerContextMenu, useContextMenu } from '../../ui/menuStore';
import { PopShell } from '../vault/PopShell';
import { closeVaultPop, type VaultPopState } from '../vault/vaultPopStore';
import { useWorkspaceCounts } from './useWorkspaceCounts';
import { openWorkspaceSheet } from './workspaceSheetStore';
import { askDeleteWorkspace } from './workspaceWork';

interface Props {
  pop: VaultPopState;
  /** The live workspaces, Main first. */
  workspaces: Workspace[];
  all: Workspace[];
  current: string | null;
  /** The folder open in it: "New folder…" makes one there. */
  folder: string | null;
  onPick: (id: string) => void;
}

const STEP: Record<string, number> = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };

/** The workspaces as a radio list under the switcher button: picking one closes it. */
export function WorkspacePop({ pop, workspaces, all, current, folder, onPick }: Props) {
  const counts = useWorkspaceCounts(all, pop.open);
  const list = useRef<HTMLDivElement>(null);
  const menu = useContextMenu();
  const menuRow = useRef<HTMLElement | null>(null);

  const checkedRow = () => list.current?.querySelector<HTMLElement>('[aria-checked="true"]');
  const lostFocus = () => !document.activeElement || document.activeElement === document.body;

  // Escape in a row's menu lands back on that row, not on the page behind the popover
  useEffect(() => {
    const row = menuRow.current;
    if (menu !== null || !row) return;
    menuRow.current = null;
    if (pop.open && lostFocus()) (row.isConnected ? row : checkedRow())?.focus();
  }, [menu, pop.open]);

  // a delete from another device can take away the row that has focus: the checked one takes over
  const seen = useRef(false);
  useEffect(() => {
    if (seen.current && pop.open && lostFocus()) checkedRow()?.focus();
    seen.current = true;
  }, [workspaces, pop.open]);

  // the sheets open over the page, so the popover gives way first (focus goes back to its button)
  const rename = (id: string) => {
    closeVaultPop();
    openWorkspaceSheet({ kind: 'rename', id });
  };
  const remove = (id: string) => {
    closeVaultPop();
    void askDeleteWorkspace(id);
  };

  useEffect(
    () =>
      registerContextMenu('ws', (el) => {
        menuRow.current = el as HTMLElement;
        const w = workspaces.find((x) => x.id === el.dataset.wsId);
        return w
          ? workspaceMenu(
              w,
              () => rename(w.id),
              () => remove(w.id),
            )
          : [];
      }),
    [workspaces],
  );

  const onKeyDown = (e: KeyboardEvent) => {
    const rows = [...(list.current?.querySelectorAll<HTMLElement>('[role=radio]') ?? [])];
    const at = rows.indexOf(document.activeElement as HTMLElement);
    const row = rows[at];
    if (row && e.key === 'F2') {
      e.preventDefault();
      return rename(row.dataset.wsId ?? '');
    }
    if (row && e.key === 'Delete') {
      e.preventDefault();
      return row.dataset.main === undefined ? remove(row.dataset.wsId ?? '') : undefined;
    }
    const to =
      e.key === 'Home'
        ? 0
        : e.key === 'End'
          ? rows.length - 1
          : e.key in STEP
            ? (at + (STEP[e.key] ?? 0) + rows.length) % rows.length
            : -1;
    if (to < 0) return;
    e.preventDefault();
    rows[to]?.focus();
  };

  return (
    <PopShell pop={pop} label="Workspace" className="ws-pop">
      <p className="label pop-label">Workspace</p>
      <div
        ref={list}
        className="pop-list"
        role="radiogroup"
        aria-label="Workspace"
        onKeyDown={onKeyDown}
      >
        {workspaces.map((w) => (
          <button
            key={w.id}
            type="button"
            role="radio"
            aria-checked={w.id === current}
            aria-label={w.name === '' ? 'Workspace' : undefined}
            data-autofocus={w.id === current ? '' : undefined}
            data-ctx="ws"
            data-ws-id={w.id}
            data-main={w.isMain ? '' : undefined}
            className="p-row"
            onClick={() => {
              closeVaultPop(pop.id);
              onPick(w.id);
            }}
          >
            <span className="radio" />
            <span className="grow">{w.name}</span>
            <span className="s">{counts.get(w.id) ?? 0}</span>
          </button>
        ))}
      </div>
      <div className="pop-sep" />
      <button
        type="button"
        className="p-row dim"
        onClick={() => {
          closeVaultPop(pop.id);
          openWorkspaceSheet({ kind: 'new' });
        }}
      >
        <Icon name="plus" />
        <span className="grow">New workspace…</span>
      </button>
      {current !== null && (
        <button
          type="button"
          className="p-row dim"
          onClick={() => {
            closeVaultPop(pop.id);
            openWorkspaceSheet({ kind: 'folder-new', workspace: current, parent: folder });
          }}
        >
          <Icon name="folder" />
          <span className="grow">New folder…</span>
        </button>
      )}
    </PopShell>
  );
}
