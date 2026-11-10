import { menuSnapshot } from '../../ui/menuStore';
import { dropVaultPop, openVaultPop, toggleVaultPop, vaultPopSnapshot } from './vaultPopStore';

/** What the login menu can open. Menu items carry only the id. */
export interface VaultPops {
  generate: (id: string) => void;
  history: (id: string) => void;
}

/** A popover chosen from the menu grows from where the menu was. */
function fromMenu() {
  const menu = menuSnapshot();
  const x = menu?.x ?? 0;
  const y = menu?.y ?? 0;
  return { rect: { left: x, top: y, right: x, bottom: y }, atPoint: true };
}

export const menuPops: VaultPops = {
  generate: (id) => openVaultPop({ kind: 'generate', purpose: 'save', itemId: id }, fromMenu()),
  history: (id) => openVaultPop({ kind: 'history', purpose: 'save', itemId: id }, fromMenu()),
};

/** The dice in the detail's password row: saves onto the login. */
export const toggleGenerator = (id: string, trigger: HTMLElement): void =>
  toggleVaultPop({ kind: 'generate', purpose: 'save', itemId: id }, trigger);

/** The dice in the password field while editing: only fills the draft. */
export const toggleDraftGenerator = (use: (password: string) => void, trigger: HTMLElement): void =>
  toggleVaultPop({ kind: 'generate', purpose: 'draft', itemId: null, use }, trigger);

/** The form is going away; a generator open for it has nothing left to fill. */
export function dropDraftGenerator(): void {
  if (vaultPopSnapshot()?.purpose === 'draft') dropVaultPop();
}
