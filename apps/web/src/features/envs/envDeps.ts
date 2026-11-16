import type { SecretSession } from '@cache/core';
import { toast } from '../../lib/toast';
import { secretsSession } from '../lock/secretsSession';
import { findEntry, findFile, type EnvTree } from './envTree';

export interface EnvDeps {
  session: SecretSession;
  tree: EnvTree;
  /** Everything again; for projects and files being made, renamed or removed. */
  reload: () => Promise<void>;
  /** One file's lines again; for writes inside a file. */
  reloadFile: (fileId: string) => Promise<void>;
  /** The open file, if any. */
  selectedId: string | null;
  /** Opens a file (or none). */
  select: (fileId: string | null) => void;
  /** Where the selection goes when the open file is trashed; `select` when absent. A phone goes to the list. */
  leave?: (nextId: string | null) => void;
}

export const SERVER = 'Could not reach the server';
/** Long enough to find the button: Undo is the only way back from a delete. */
export const UNDO_SECONDS = 8;
export const refused = () => toast('Allow clipboard access to copy');

/** Every action reads the latest deps and the live session when it runs, never before. */
export function envScope(deps: { current: EnvDeps }) {
  const d = () => deps.current;
  const live = () => secretsSession() === d().session;
  return {
    d,
    live,
    /** The line as it is now, and only while secrets are open. */
    entry: (id: string) => (live() ? findEntry(d().tree, id) : undefined),
    file: (id: string) => (live() ? findFile(d().tree, id) : undefined),
  };
}
export type EnvScope = ReturnType<typeof envScope>;
