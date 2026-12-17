import type { ScopeChoice } from '@cache/core';

/** The line under the Ask title, as drawn on the board. */
export const askScopeText = (choice: ScopeChoice, name: string, folderName = ''): string => {
  const where =
    choice === 'all'
      ? 'every workspace'
      : choice === 'folder'
        ? folderName || 'this folder'
        : name || 'this workspace';
  return `Ask across the notes and docs in ${where}. Answers point back to where they came from.`;
};
