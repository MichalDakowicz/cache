import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Doc, OutlineItem } from '@cache/core';
import { currentHeading, outlineOf } from '../../lib/docOutline';
import { routeOf, type DocRoute } from '../../lib/docRoute';
import { useStore } from '../../lib/store';
import { HIDE_MS } from '../../ui/motion';
import { bindOpenDoc, closeDoc, menus, nav } from '../notes/noteNav';
import { NoteFoot } from '../notes/NoteFoot';
import { OpenShell } from '../notes/OpenShell';
import { useOpenGrow } from '../notes/useOpenGrow';
import { DocBar } from './DocBar';
import { DocBody } from './DocBody';
import { OutlineSheet } from './OutlineSheet';
import { useDocs } from './useDocs';
import { useDocSession } from './useDocSession';
import { useDocWikilinks } from './useDocWikilinks';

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
    <Opened
      key={String(shown.route.routeKey)}
      route={shown.route}
      doc={doc ?? shown.doc}
      animated={style}
      onBound={onBound}
    />
  );
}

interface OpenedProps {
  route: DocRoute;
  doc: Doc | null;
  animated: object;
  onBound: (key: number, id: string) => void;
}

function Opened({ route, doc, animated, onBound }: OpenedProps) {
  const { editor, id, split, meta, foot, body, flush } = useDocSession(route, doc, onBound);
  const [outline, setOutline] = useState(false);
  const [jump, setJump] = useState<{ row: number; n: number } | null>(null);
  const items = useMemo(() => outlineOf(body), [body]);

  const back = useCallback(() => {
    void flush();
    closeDoc();
  }, [flush]);
  const onLink = useDocWikilinks(id, back);

  const pick = (item: OutlineItem) => {
    setOutline(false);
    // the sheet is its own window until it has slid away: the caret can only land after
    setTimeout(() => {
      setJump({ row: item.line, n: (jump?.n ?? 0) + 1 });
      editor.activate(item.line);
    }, HIDE_MS + 40);
  };

  return (
    <OpenShell animated={animated} tint={null} split={split} onBack={back}>
      <DocBar
        onBack={back}
        outline={items.length > 0}
        onOutline={() => setOutline(true)}
        menu={id !== null}
        onMenu={() => id && menus.set({ docSheet: id })}
      />
      <DocBody editor={editor} meta={meta} onLink={onLink} jump={jump} />
      <NoteFoot label={foot} />
      <OutlineSheet
        visible={outline}
        items={items}
        current={currentHeading(items, editor.active?.row ?? 0)}
        onPick={pick}
        onClose={() => setOutline(false)}
      />
    </OpenShell>
  );
}
