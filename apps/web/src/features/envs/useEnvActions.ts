import { useEffect, useMemo, useRef } from 'react';
import { envScope, type EnvDeps } from './envDeps';
import { buildEntryActions, type EntryActions } from './envEntryActions';
import { buildFileActions, type FileActions } from './envFileActions';
import { buildMergeActions, type MergeActions } from './envMergeActions';

export type EnvActions = EntryActions & FileActions & MergeActions;

/** One object of actions that stays the same while its deps change underneath. */
export function useEnvActions(deps: EnvDeps): EnvActions {
  const latest = useRef(deps);
  useEffect(() => {
    latest.current = deps;
  });
  return useMemo(() => {
    const scope = envScope(latest);
    return { ...buildEntryActions(scope), ...buildFileActions(scope), ...buildMergeActions(scope) };
  }, []);
}
