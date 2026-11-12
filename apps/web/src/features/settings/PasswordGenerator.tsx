import { useEffect } from 'react';
import '../../styles.vault.pop.css';
import { GeneratorPopover } from '../vault/GeneratorPopover';
import { PopShell } from '../vault/PopShell';
import { closeVaultPop, dropVaultPop, useVaultPop } from '../vault/vaultPopStore';

/**
 * The vault's generator over the Change password sheet. Its button reads "Use" and only fills the
 * field that opened it; what it generated is gone with the popover or the sheet.
 */
export function PasswordGenerator() {
  const pop = useVaultPop();
  useEffect(() => dropVaultPop, []);
  if (!pop || pop.kind !== 'generate') return null;
  return (
    <PopShell key={pop.id} pop={pop} label="Generate a password" className="gen">
      <GeneratorPopover
        useLabel="Use"
        onUse={(password) => {
          pop.use?.(password);
          return true;
        }}
        onDone={() => closeVaultPop(pop.id)}
      />
    </PopShell>
  );
}
