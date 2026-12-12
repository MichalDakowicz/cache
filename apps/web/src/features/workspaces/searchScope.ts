import {
  effectiveScope,
  firstPullSettled,
  parseWorkspace,
  scopeTarget,
  whenFirstPullSettled,
  type ScopeChoice,
} from '@cache/core';
import { getSyncEngine } from '../sync/syncInstance';
import { useCurrentWorkspace } from './useCurrentWorkspace';
import {
  rememberScope,
  storedScope,
  storedWorkspace,
  useStoredScope,
  useStoredWorkspace,
} from './workspaceMemory';

/**
 * The scope of the palette: the choice in force, the workspace it names (null = all, undefined =
 * "this workspace" is not known yet, so nothing is searched), whether there is anything to choose
 * (more than one workspace), and the name in view.
 */
export function useSearchScope() {
  const { all, live, settled, current } = useCurrentWorkspace();
  const stored = useStoredScope();
  const remembered = useStoredWorkspace();
  return {
    choice: effectiveScope(stored, live.length),
    workspace: scopeTarget(stored, remembered, all, settled),
    multi: live.length > 1,
    name: live.find((w) => w.id === current)?.name ?? '',
    set: (next: ScopeChoice) => rememberScope(next),
  };
}

/**
 * The workspace a question searches (null: every one), read when it is submitted. While "this
 * workspace" is not known yet it waits for the first pull instead of going out unscoped.
 */
export async function resolveAskScope(): Promise<string | null> {
  // what was chosen is read before anything waits: it is the choice at the moment of asking
  const stored = storedScope();
  const remembered = storedWorkspace();
  const all = async () => (await (await getSyncEngine()).rows('workspaces')).map(parseWorkspace);
  const read = (settled: boolean, rows: Awaited<ReturnType<typeof all>>) =>
    scopeTarget(stored, remembered, rows, settled);
  const first = read(firstPullSettled(), await all().catch(() => []));
  if (first !== undefined) return first;
  await whenFirstPullSettled();
  return read(true, await all().catch(() => [])) ?? null;
}
