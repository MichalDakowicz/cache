import type { VaultItem } from '@cache/core';

/** What the Trash shows of a login: its name and when it changed, never a secret. */
export interface TrashedLogin {
  id: string;
  title: string;
  updatedAt: string;
}

/** The decrypted logins cut down at once to their names, so the rest is never held. */
export const nameOnly = (items: VaultItem[]): TrashedLogin[] =>
  items.map(({ id, title, updatedAt }) => ({ id, title, updatedAt }));

/** Trashed logins show only while secrets are open, in the Trash, and with no filter applied. */
export const showTrashedLogins = (view: string, open: boolean, filtered: boolean): boolean =>
  view === 'trash' && open && !filtered;
