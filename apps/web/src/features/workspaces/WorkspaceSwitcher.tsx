import { useEffect, useRef } from 'react';
import '../../styles.workspaces.css';
import { NoteIcon } from '../notes/noteIcons';
import {
  dropVaultPop,
  toggleVaultPop,
  useVaultPop,
  vaultPopSnapshot,
} from '../vault/vaultPopStore';
import type { CurrentWorkspace } from './useCurrentWorkspace';
import { WorkspacePop } from './WorkspacePop';

type Props = Pick<CurrentWorkspace, 'all' | 'live' | 'current' | 'select' | 'folder' | 'folders'>;

/**
 * The button that leads the tag row, showing the workspace in view, or the folder open in it (the
 * levels above read as buttons before it); it opens the list of workspaces.
 */
export function WorkspaceSwitcher({ all, live, current, select, folder, folders }: Props) {
  const button = useRef<HTMLButtonElement>(null);
  const pop = useVaultPop();
  const open = pop?.kind === 'workspace' && pop.trigger === button.current ? pop : null;
  const name =
    (folder === null ? undefined : folders.find((f) => f.id === folder)?.name) ??
    live.find((w) => w.id === current)?.name ??
    '';

  // leaving the screen, or Main going away, leaves nothing for the popover to point at
  const trigger = open?.trigger;
  useEffect(() => {
    if (!trigger) return;
    return () => {
      if (vaultPopSnapshot()?.trigger === trigger) dropVaultPop();
    };
  }, [trigger]);

  return (
    <>
      <button
        ref={button}
        className="ws-btn"
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open?.open === true}
        aria-label="Workspace"
        // it drops where it reads: the open folder, else the workspace (the first crumb is the top)
        data-drop={
          folder !== null
            ? `folder:${folder}`
            : current === null
              ? undefined
              : `workspace:${current}`
        }
        disabled={current === null}
        onClick={() => {
          if (button.current) {
            toggleVaultPop(
              { kind: 'workspace', purpose: 'draft', itemId: null, align: 'left' },
              button.current,
            );
          }
        }}
      >
        <span className="ws-name">{name}</span>
        <NoteIcon name="chevron" />
      </button>
      {open && (
        <WorkspacePop
          pop={open}
          workspaces={live}
          all={all}
          current={current}
          folder={folder}
          onPick={select}
        />
      )}
    </>
  );
}
