import { useCallback, useMemo } from 'react';
import { currentHash, navigate, useNavLog } from './nav';
import { current } from './navLog';
import {
  openTarget,
  parseRoute,
  routeHash,
  type OpenTarget,
  type Route,
  type Section,
} from './route';

export interface RouteState extends Route {
  go: (section: Section, ...rest: string[]) => void;
}

export function currentSection(): Section {
  return parseRoute(currentHash()).section;
}

export function useRoute(): RouteState {
  const hash = current(useNavLog());
  const route = useMemo(() => parseRoute(hash), [hash]);
  const go = useCallback((section: Section, ...rest: string[]) => {
    navigate(routeHash(section, rest));
  }, []);
  return { ...route, go };
}

/** The note or doc the address says is open, if any. Stable while it stays the same. */
export function useOpenTarget(): OpenTarget | null {
  const hash = current(useNavLog());
  const target = openTarget(parseRoute(hash));
  const { kind, id } = target ?? {};
  return useMemo(() => (kind && id ? { kind, id } : null), [kind, id]);
}
