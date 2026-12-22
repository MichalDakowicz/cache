import type { EnvTree } from '@cache/core';

/** The project a file dropped on the list goes to: the one it landed on, else the open file's; null when neither is there. */
export function dropProjectId(
  tree: EnvTree,
  landedOn: string | undefined,
  openProjectId: string | undefined,
): string | null {
  const has = (id: string | undefined) => (id && tree.some((p) => p.project.id === id) ? id : null);
  return has(landedOn) ?? has(openProjectId);
}

/** A project name guess from a dropped or picked file: `matro.env` gives `matro`; `.env` and `.env.production` give none. */
export function projectNameFor(fileName: string): string {
  const base = fileNameFor(fileName);
  if (/^\.env/i.test(base)) return '';
  return base.replace(/\.env$/i, '').trim();
}

/** The file name for a dropped file: its own. */
export const fileNameFor = (fileName: string): string =>
  (fileName.split(/[\\/]/).pop() ?? '').trim();
