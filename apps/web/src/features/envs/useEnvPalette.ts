import { useEffect, useMemo, useState } from 'react';
import { listEnvFiles, listEnvProjects } from '@cache/core';
import { envEntries, type EnvFileLine, type PaletteEntry } from '../../lib/palette';
import { secretsSession, useSecretsSession } from '../lock/secretsSession';

/**
 * Env files for the Ctrl K palette, only while it is open and secrets are open. Project and file
 * names are read through the session, kept as names alone, and dropped the moment the palette
 * closes or secrets lock. Keys and values are never read, and nothing reaches search or the AI.
 */
export function useEnvPalette(open: boolean, query: string): PaletteEntry[] {
  const session = useSecretsSession();
  const [files, setFiles] = useState<EnvFileLine[]>([]);

  useEffect(() => {
    setFiles([]);
    if (!open || !session) return;
    let live = true;
    void (async () => {
      const projects = await listEnvProjects(session);
      const lines = await Promise.all(
        projects.map(async (p) =>
          (await listEnvFiles(session, p.id)).map((f) => ({
            id: f.id,
            project: p.name,
            file: f.name,
          })),
        ),
      );
      if (live && secretsSession() === session) setFiles(lines.flat());
    })().catch(() => undefined);
    return () => {
      live = false;
    };
  }, [open, session]);

  return useMemo(() => (session ? envEntries(files, query) : []), [session, files, query]);
}
