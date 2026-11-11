import { useMemo, useRef } from 'react';
import { buildVaultActions, type VaultActionDeps, type VaultActions } from './vaultActions';

export type { VaultActions } from './vaultActions';

/** What the menu, the shortcuts and the detail buttons ask for; toasts carry only the drawn copy. */
export function useVaultActions(deps: VaultActionDeps): VaultActions {
  const latest = useRef(deps);
  latest.current = deps;
  return useMemo(() => buildVaultActions(latest), []);
}
