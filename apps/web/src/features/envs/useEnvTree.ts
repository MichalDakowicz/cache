import { useCallback, useEffect, useRef, useState } from 'react';
import { listEnvEntries, listEnvFiles, listEnvProjects, type SecretSession } from '@cache/core';
import { toast } from '../../lib/toast';
import { secretsSession } from '../lock/secretsSession';
import { onSecretsChanged, touchesAny } from '../sync/secretsLive';
import type { EnvTree } from './envTree';

export interface EnvTreeState {
  tree: EnvTree;
  /** False until the first read has come back, so "Nothing here." never flashes. */
  loaded: boolean;
  /** Everything again: for projects and files being made, renamed or removed. */
  reload: () => Promise<void>;
  /** Only this file's lines (and so its counts): for writes inside one file. */
  reloadFile: (fileId: string) => Promise<void>;
}

const ENV_TABLES = ['env_projects', 'env_files', 'env_entries'] as const;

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
 * Every project, file and line, decrypted through the open session. The screen reloads after its
 * own writes and, quietly, when another device changes a project, file or line. It lives in this
 * component alone.
 */
export function useEnvTree(session: SecretSession): EnvTreeState {
  const [tree, setTree] = useState<EnvTree>([]);
  const [loaded, setLoaded] = useState(false);
  const latest = useRef(0);
  /** Counts file reads that landed, so a whole read that started earlier can tell it is older. */
  const fileReads = useRef(0);
  const fileTickets = useRef(new Map<string, number>());

  const read = useCallback(
    async (quiet: boolean) => {
      const ticket = ++latest.current;
      const stale = () => ticket !== latest.current || secretsSession() !== session;
      try {
        let next: EnvTree;
        let seen: number;
        do {
          seen = fileReads.current;
          next = await readTree(session);
          if (stale()) return;
        } while (seen !== fileReads.current);
        setTree(next);
        setLoaded(true);
      } catch {
        // a lock in the meantime is not a network problem; a background read keeps what is shown
        if (!quiet && !stale()) toast('Could not reach the server');
      }
    },
    [session],
  );
  const reload = useCallback(() => read(false), [read]);

  const reloadFile = useCallback(
    async (fileId: string) => {
      const ticket = (fileTickets.current.get(fileId) ?? 0) + 1;
      fileTickets.current.set(fileId, ticket);
      try {
        const entries = await listEnvEntries(session, fileId);
        if (fileTickets.current.get(fileId) !== ticket || secretsSession() !== session) return;
        fileReads.current += 1;
        setTree((now) =>
          now.map((p) => ({
            ...p,
            files: p.files.map((f) => (f.file.id === fileId ? { ...f, entries } : f)),
          })),
        );
      } catch {
        if (fileTickets.current.get(fileId) === ticket && secretsSession() === session) {
          toast('Could not reach the server');
        }
      }
    },
    [session],
  );

  useEffect(() => {
    void reload();
    return () => {
      latest.current += 1;
    };
  }, [reload]);

  // vault changes are none of the tree's business: reading it all again would cost a decrypt of every line
  useEffect(
    () =>
      onSecretsChanged((tables) => {
        if (touchesAny(tables, ENV_TABLES)) void read(true);
      }),
    [read],
  );

  return { tree, loaded, reload, reloadFile };
}
