import { useCallback, useEffect, useMemo, useRef } from 'react';
import type { Doc } from '@cache/core';
import { routeOf, type DocRoute } from '../../lib/docRoute';
import { useStore } from '../../lib/store';
import { bindOpenDoc, closeDoc, nav } from '../notes/noteNav';
import { useOpenGrow } from '../notes/useOpenGrow';
import { DocOpened } from './DocOpened';
import { useDocs } from './useDocs';

interface Shown {
  route: DocRoute;
  doc: Doc | null;
}

/** Boards 27–31: a doc full screen. It grows from its card; Back saves and shrinks it into it. */
export function DocScreen() {
  const { openDoc: open } = useStore(nav);
  const { all, loaded } = useDocs();
  const bound = useRef<{ key: number; id: string } | null>(null);
  const route = useMemo(() => (open ? routeOf(open, bound.current) : null), [open]);
  const doc = route?.id ? (all.find((d) => d.id === route.id) ?? null) : null;
  const current = useMemo<Shown | null>(
    () => (route && (route.id === null || doc) ? { route, doc } : null),
    [route, doc],
  );
  // keyed by the route, so a new doc getting its id does not grow again
  const { shown, style } = useOpenGrow(current, route?.routeKey ?? null, route?.from ?? null);

  // a doc just made has no row for a moment: that is not "gone"
  const seenKey = useRef<string | number | null>(null);
  if (doc && route) seenKey.current = route.routeKey;
  useEffect(() => {
    if (!route?.id || !loaded || doc) return;
    if (route.bound && seenKey.current !== route.routeKey) return;
    closeDoc();
  }, [route, loaded, doc]);

  const onBound = useCallback((key: number, id: string) => {
    bound.current = { key, id };
    bindOpenDoc(key, id);
  }, []);

  if (!shown) return null;
  return (
    <DocOpened
      key={String(shown.route.routeKey)}
      route={shown.route}
      doc={doc ?? shown.doc}
      animated={style}
      onBound={onBound}
    />
  );
}
