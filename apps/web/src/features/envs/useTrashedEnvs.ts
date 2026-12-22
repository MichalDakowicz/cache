import {
  deleteEnvFile,
  deleteEnvFileOnLeave,
  deleteEnvProject,
  deleteEnvProjectOnLeave,
  listTrashedEnvs,
  restoreEnvFile,
  restoreEnvProject,
  trashEnvFile,
  trashEnvProject,
  type TrashedEnv,
} from '@cache/core';
import { useTrashed, type TrashedSource } from '../trash/useTrashed';
import { TRASHED_ENV_MENU } from '../../ui/menuStore';

const restored = 'Moved back to envs';

/** The env files and projects in the Trash: names only, never a key or a value. */
export const trashedEnvs: TrashedSource<TrashedEnv> = {
  read: listTrashedEnvs,
  tables: ['env_projects', 'env_files'],
  failed: 'Could not reach the server',
  ctx: TRASHED_ENV_MENU,
  parentOf: (item) => item.projectId,
  moves: ({ id, kind, projectId, projectTrashed }) =>
    kind === 'project'
      ? {
          restore: () => restoreEnvProject(id),
          retrash: () => trashEnvProject(id),
          remove: () => deleteEnvProject(id),
          removeOnLeave: () => deleteEnvProjectOnLeave(id),
          restored,
        }
      : {
          // brings a trashed project back with the file, so Undo has to put both away again
          restore: () => restoreEnvFile(id),
          retrash: async () => {
            await trashEnvFile(id);
            if (projectTrashed) await trashEnvProject(projectId);
          },
          remove: () => deleteEnvFile(id),
          removeOnLeave: () => deleteEnvFileOnLeave(id),
          restored,
        },
};

export const useTrashedEnvs = (inTrash: boolean) => useTrashed(inTrash, trashedEnvs);
