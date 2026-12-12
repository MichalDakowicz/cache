import { useRef, type KeyboardEvent } from 'react';
import type { Workspace } from '@cache/core';
import '../../styles.vault.pop.css';
import '../../styles.ask.pop.css';
import { PopShell } from '../vault/PopShell';
import { closeVaultPop, type VaultPopState } from '../vault/vaultPopStore';
import { useWorkspaceCounts } from './useWorkspaceCounts';

interface Props {
  pop: VaultPopState;
  /** The live workspaces, Main first. */
  workspaces: Workspace[];
  all: Workspace[];
  current: string | null;
  onPick: (id: string) => void;
}

const STEP: Record<string, number> = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };

/** The workspaces as a radio list under the switcher button: picking one closes it. */
export function WorkspacePop({ pop, workspaces, all, current, onPick }: Props) {
  const counts = useWorkspaceCounts(all, pop.open);
  const list = useRef<HTMLDivElement>(null);

  const onKeyDown = (e: KeyboardEvent) => {
    const rows = [...(list.current?.querySelectorAll<HTMLElement>('[role=radio]') ?? [])];
    const at = rows.indexOf(document.activeElement as HTMLElement);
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
    </PopShell>
  );
}
