import type { EnvEntry } from '../secrets';
import { entryLines } from './envText';
import type { EnvProjectView, EnvTree } from './envTree';

/** Another line of the file with this key: a key is never in a file twice. */
export const twinEntry = (entries: EnvEntry[], key: string, exceptId?: string) =>
  entryLines(entries).find((e) => e.key === key && e.id !== exceptId);

export const fileNamed = (project: EnvProjectView, name: string, exceptId?: string) =>
  project.files.find((f) => f.file.name === name && f.file.id !== exceptId);

export const projectNamed = (tree: EnvTree, name: string, exceptId?: string) =>
  tree.find((p) => p.project.name === name && p.project.id !== exceptId);
