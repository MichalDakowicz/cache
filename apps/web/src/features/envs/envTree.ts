import type { EnvEntry, EnvFile, EnvProject } from '@cache/core';
import { keyCount, type ProjectGroup } from './envText';

export interface EnvFileView {
  file: EnvFile;
  entries: EnvEntry[];
}
export interface EnvProjectView {
  project: EnvProject;
  files: EnvFileView[];
}
export type EnvTree = EnvProjectView[];

export interface FoundFile {
  project: EnvProject;
  view: EnvFileView;
}

export function findFile(tree: EnvTree, fileId: string): FoundFile | undefined {
  for (const p of tree) {
    const view = p.files.find((f) => f.file.id === fileId);
    if (view) return { project: p.project, view };
  }
  return undefined;
}

export function findEntry(
  tree: EnvTree,
  entryId: string,
): (FoundFile & { entry: EnvEntry }) | undefined {
  for (const p of tree) {
    for (const view of p.files) {
      const entry = view.entries.find((e) => e.id === entryId);
      if (entry) return { project: p.project, view, entry };
    }
  }
  return undefined;
}

export const groupsOf = (tree: EnvTree): ProjectGroup[] =>
  tree.map((p) => ({
    id: p.project.id,
    name: p.project.name,
    files: p.files.map((f) => ({
      id: f.file.id,
      name: f.file.name,
      keys: keyCount(f.entries),
      keyNames: f.entries.flatMap((e) => (e.type === 'entry' ? [e.key] : [])),
    })),
  }));

/** The files in the order the list shows them. */
export const flatFiles = (groups: ProjectGroup[]): { id: string }[] =>
  groups.flatMap((g) => g.files);

/** The most recent change in the file: its own row or any of its lines. */
export function changedAt(view: EnvFileView): string {
  return view.entries.reduce(
    (latest, e) => (e.updatedAt > latest ? e.updatedAt : latest),
    view.file.updatedAt,
  );
}

/** The project a file dropped on the list goes to: the one it landed on, else the open file's; null when neither is there. */
export function dropProjectId(
  tree: EnvTree,
  landedOn: string | undefined,
  openProjectId: string | undefined,
): string | null {
  const has = (id: string | undefined) => (id && tree.some((p) => p.project.id === id) ? id : null);
  return has(landedOn) ?? has(openProjectId);
}
