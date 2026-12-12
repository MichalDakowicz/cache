/** Where a search or a question looks: the workspace in view, or every workspace. */
export type ScopeChoice = 'this' | 'all';

export const parseScope = (raw: string | null): ScopeChoice => (raw === 'all' ? 'all' : 'this');

/** The scope in force: with only Main there is nothing to choose, so it is always this workspace. */
export const effectiveScope = (stored: ScopeChoice, workspaces: number): ScopeChoice =>
  workspaces > 1 ? stored : 'this';

/** What the search calls take: the workspace id, or null for all of them. */
export const workspaceParam = (choice: ScopeChoice, current: string | null): string | null =>
  choice === 'all' ? null : current;

/** The line under the Ask title, as drawn on the board. */
export const askScopeText = (choice: ScopeChoice, name: string): string =>
  `Ask across the notes and docs in ${choice === 'all' ? 'every workspace' : name || 'this workspace'}. Answers point back to where they came from.`;
