import { navigate } from '../../lib/nav';
import { vaultHash } from '../../lib/route';
import { menuSnapshot } from '../../ui/menuStore';
import { dropVaultPop, openVaultPop, toggleVaultPop, vaultPopSnapshot } from './vaultPopStore';

/** What the login menu can open. Menu items carry only the id. */
export interface VaultPops {
  generate: (id: string) => void;
  history: (id: string) => void;
}

/** The open edit form, so the menu can fill its draft instead of writing under it. */
export interface DraftTarget {
  /** The login being edited; null for a new one. */
  id: string | null;
  use: (password: string) => void;
  /** The password input: where focus goes back to, so Ctrl Enter keeps working. */
  focus: () => HTMLElement | null;
}

let draft: DraftTarget | null = null;

/** The form is going away; a generator open for it has nothing left to fill. */
export function dropDraftGenerator(): void {
  if (vaultPopSnapshot()?.purpose === 'draft') dropVaultPop();
}

/** An edit form announces itself while it is open. */
export function registerDraft(target: DraftTarget): () => void {
  draft = target;
  return () => {
    if (draft === target) draft = null;
    dropDraftGenerator();
  };
}

/** A popover chosen from the menu grows from where the menu was. */
function fromMenu() {
  const menu = menuSnapshot();
  const x = menu?.x ?? 0;
  const y = menu?.y ?? 0;
  return { rect: { left: x, top: y, right: x, bottom: y }, atPoint: true };
}

/** The login's row: where focus goes back to after a popover that came from the menu. */
const rowOf = (id: string) => () =>
  [...document.querySelectorAll<HTMLElement>('.vault .row')].find((r) => r.dataset.id === id);

/**
 * The popover is for the login the menu was opened on, so that login is selected first (a right
 * click does not select). Its row is where focus returns to.
 */
function forLogin(id: string, kind: 'generate' | 'history'): void {
  navigate(vaultHash(id));
  openVaultPop({ kind, purpose: 'save', itemId: id }, { ...fromMenu(), returnFocus: rowOf(id) });
}

export const menuPops: VaultPops = {
  generate: (id) => {
    // while that login is being edited the generator fills the draft, never the saved login
    if (draft && draft.id === id) {
      const { use, focus } = draft;
      return openVaultPop(
        { kind: 'generate', purpose: 'draft', itemId: null, use },
        { ...fromMenu(), returnFocus: focus },
      );
    }
    forLogin(id, 'generate');
  },
  history: (id) => forLogin(id, 'history'),
};

/** The dice in the detail's password row: saves onto the login. */
export const toggleGenerator = (id: string, trigger: HTMLElement): void =>
  toggleVaultPop({ kind: 'generate', purpose: 'save', itemId: id }, trigger);

/** The dice in the password field while editing: only fills the draft. */
export const toggleDraftGenerator = (
  use: (password: string) => void,
  trigger: HTMLElement,
  focus: () => HTMLElement | null,
): void =>
  toggleVaultPop({ kind: 'generate', purpose: 'draft', itemId: null, use }, trigger, focus);
