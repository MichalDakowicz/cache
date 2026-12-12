import type { ScopeChoice } from '@cache/core';

/** The line under the Ask title, as drawn on the board. */
export const askScopeText = (choice: ScopeChoice, name: string): string =>
  `Ask across the notes and docs in ${choice === 'all' ? 'every workspace' : name || 'this workspace'}. Answers point back to where they came from.`;
