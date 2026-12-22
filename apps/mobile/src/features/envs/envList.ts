import {
  listEnvEntries,
  listEnvFiles,
  listEnvProjects,
  type ProjectGroup,
  type SecretSession,
} from '@cache/core';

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
