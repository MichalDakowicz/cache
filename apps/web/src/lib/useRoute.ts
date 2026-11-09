import { useCallback, useEffect, useState } from 'react';
import { parseRoute, routeHash, type Route, type Section } from './route';

export interface RouteState extends Route {
  go: (section: Section, ...rest: string[]) => void;
}

export function currentSection(): Section {
  return parseRoute(location.hash).section;
}

export function useRoute(): RouteState {
  const [route, setRoute] = useState(() => parseRoute(location.hash));

  useEffect(() => {
    const onChange = () => setRoute(parseRoute(location.hash));
    if (!location.hash) history.replaceState(null, '', routeHash(parseRoute('').section));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);

  const go = useCallback((section: Section, ...rest: string[]) => {
    const next = routeHash(section, rest);
    if (location.hash !== next) location.hash = next;
  }, []);

  return { ...route, go };
}
