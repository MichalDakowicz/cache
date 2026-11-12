import { useEffect } from 'react';
import type { SecretSession, VaultItem } from '@cache/core';
import '../../styles.vault.pop.css';
import { GeneratorPopover } from './GeneratorPopover';
import { HistoryPopover } from './HistoryPopover';
import { PopShell } from './PopShell';
import type { VaultActions } from './useVaultActions';
import { closeVaultPop, dropVaultPop, useVaultPop } from './vaultPopStore';

interface Props {
  session: SecretSession;
  items: VaultItem[];
  actions: VaultActions;
}

/** Placement guess for the history list, which fills in after it opens. */
const HISTORY_MIN_HEIGHT = 120;

/**
 * The generator and the password history. Part of the vault view, so locking or leaving the
 * screen unmounts it and drops whatever it showed.
 */
export function VaultPopovers({ session, items, actions }: Props) {
  const pop = useVaultPop();
  const login = pop?.itemId ? items.find((i) => i.id === pop.itemId) : undefined;
  // a popover belongs to the login it opened for: that login going to the trash ends it
  const orphaned = !!pop && pop.itemId !== null && !login;

  useEffect(() => {
    if (orphaned) closeVaultPop();
  }, [orphaned]);
  useEffect(() => dropVaultPop, []);

  if (!pop || orphaned || (pop.kind !== 'generate' && pop.kind !== 'history')) return null;
  // by id: an answer that arrives after another popover opened must not close that one
  const close = () => closeVaultPop(pop.id);

  if (pop.kind === 'history' && pop.itemId) {
    return (
      <PopShell key={pop.id} pop={pop} label="Password history" minHeight={HISTORY_MIN_HEIGHT}>
        <HistoryPopover session={session} itemId={pop.itemId} onClose={close} />
      </PopShell>
    );
  }

  const draft = pop.purpose === 'draft';
  const id = pop.itemId;
  return (
    <PopShell key={pop.id} pop={pop} label="Generate a password" className="gen">
      <GeneratorPopover
        useLabel={draft || !login ? 'Use' : `Use for ${login.title}`}
        onUse={(password) => {
          if (draft) {
            pop.use?.(password);
            return true;
          }
          return id ? actions.setPassword(id, password) : false;
        }}
        onDone={close}
      />
    </PopShell>
  );
}
