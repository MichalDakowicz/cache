// The web's env list words and matching; kept here until both apps read them from core.
import { listEnvEntries, listEnvFiles, listEnvProjects, type SecretSession } from '@cache/core';

export interface FileLine {
  id: string;
  name: string;
  keys: number;
  /** the keys' names, for the list search; never their values */
  keyNames: string[];
}
export interface ProjectGroup {
  id: string;
  name: string;
  files: FileLine[];
}

/** Projects, their files and each file's key names. Values are read and dropped here. */
export async function readGroups(session: SecretSession): Promise<ProjectGroup[]> {
  const projects = await listEnvProjects(session);
  return Promise.all(
    projects.map(async (project) => {
      const files = await listEnvFiles(session, project.id);
      return {
        id: project.id,
        name: project.name,
        files: await Promise.all(
          files.map(async (file) => {
            const entries = await listEnvEntries(session, file.id);
            const keyNames = entries.flatMap((e) => (e.type === 'entry' ? [e.key] : []));
            return { id: file.id, name: file.name, keys: keyNames.length, keyNames };
          }),
        ),
      };
    }),
  );
}

/** `6 keys`, `1 key`. */
export const keysLabel = (count: number): string => `${count} ${count === 1 ? 'key' : 'keys'}`;

/** Projects with the files whose project name, file name or key names match; all when empty. */
export function filterGroups(groups: ProjectGroup[], query: string): ProjectGroup[] {
  const q = query.trim().toLowerCase();
  if (!q) return groups;
  const has = (text: string) => text.toLowerCase().includes(q);
  return groups
    .map((g) => ({
      ...g,
      files: has(g.name) ? g.files : g.files.filter((f) => has(f.name) || f.keyNames.some(has)),
    }))
    .filter((g) => g.files.length > 0);
}
