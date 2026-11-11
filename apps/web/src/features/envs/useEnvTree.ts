import { useCallback, useEffect, useRef, useState } from 'react';
import { listEnvEntries, listEnvFiles, listEnvProjects, type SecretSession } from '@cache/core';
import { toast } from '../../lib/toast';
import { secretsSession } from '../lock/secretsSession';
import type { EnvTree } from './envTree';

export interface EnvTreeState {
  tree: EnvTree;
  /** False until the first read has come back, so "Nothing here." never flashes. */
  loaded: boolean;
  reload: () => Promise<void>;
}

async function readTree(session: SecretSession): Promise<EnvTree> {
  const projects = await listEnvProjects(session);
  return Promise.all(
    projects.map(async (project) => ({
      project,
      files: await Promise.all(
        (await listEnvFiles(session, project.id)).map(async (file) => ({
          file,
          entries: await listEnvEntries(session, file.id),
        })),
      ),
    })),
  );
}

/**
 * Every project, file and line, decrypted through the open session. Secret tables are not in
 * realtime, so the screen reloads after its own writes. It lives in this component alone.
 */
export function useEnvTree(session: SecretSession): EnvTreeState {
  const [tree, setTree] = useState<EnvTree>([]);
  const [loaded, setLoaded] = useState(false);
  const latest = useRef(0);

  const reload = useCallback(async () => {
    const ticket = ++latest.current;
    try {
      const next = await readTree(session);
      if (ticket !== latest.current || secretsSession() !== session) return;
      setTree(next);
      setLoaded(true);
    } catch {
      // a lock in the meantime is not a network problem
      if (ticket === latest.current && secretsSession() === session) {
        toast('Could not reach the server');
      }
    }
  }, [session]);

  useEffect(() => {
    void reload();
    return () => {
      latest.current += 1;
    };
  }, [reload]);

  return { tree, loaded, reload };
}
