import {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useWindowDimensions, View, type HostInstance } from 'react-native';
import { columnWidth, placeCards, type Doc, type Note, type Placed } from '@cache/core';
import { nearScreen } from '../../lib/cardWindow';
import { gridItems, gridKey, isNote, itemKey } from '../../lib/gridEntries';
import { space } from '../../theme/theme';
import { DocCard, type DocCardHandlers } from '../docs/DocCard';
import { CardImages, ScrollStep } from './cardImages';
import { NoteCard, type CardHandlers } from './NoteCard';
import { useNotes } from './useNotes';

const COLUMNS = 2;
const GAP = space.s2;

/** The docs of a grid with what their cards need: the handlers and which ones wait for a choice. */
export interface GridDocs {
  docs: Doc[];
  handlers: DocCardHandlers;
  conflicted: ReadonlySet<string>;
  refused: ReadonlySet<string>;
}

/** Two columns, each card to the shorter one: heights are measured, then `placeCards` decides. */
export function NoteGrid({
  notes,
  docs,
  handlers,
  placeOf,
}: {
  notes: Note[];
  /** Docs sit among the notes by when they were edited. */
  docs?: GridDocs | undefined;
  handlers: CardHandlers;
  /** The faint workspace name a card carries (Archive and Trash). */
  placeOf?: (item: Placed) => string;
}) {
  const { conflicted, refused } = useNotes();
  const [width, setWidth] = useState(0);
  const [heights, setHeights] = useState<Record<string, number>>({});

  const measured = useCallback((key: string, height: number) => {
    setHeights((current) =>
      Math.abs((current[key] ?? 0) - height) < 0.5 ? current : { ...current, [key]: height },
    );
  }, []);
  const measuredNote = useCallback(
    (id: string, height: number) => measured(gridKey('note', id), height),
    [measured],
  );
  const measuredDoc = useCallback(
    (id: string, height: number) => measured(gridKey('doc', id), height),
    [measured],
  );

  // Pictures mount once their card has come near the screen, and stay (shortcut: no unmount on the way back).
  const step = useContext(ScrollStep);
  const screen = useWindowDimensions().height;
  const box = useRef<HostInstance>(null);
  const [top, setTop] = useState(0);
  const [seen, setSeen] = useState<ReadonlySet<string>>(new Set());

  const items = useMemo(() => gridItems(notes, docs?.docs ?? []), [notes, docs?.docs]);
  const colWidth = columnWidth(width, COLUMNS, GAP);
  const ready = width > 0 && items.every((n) => (heights[itemKey(n)] ?? 0) > 0);
  const placed = placeCards(
    items.map((n) => heights[itemKey(n)] ?? 0),
    COLUMNS,
    colWidth,
    GAP,
  );

  useEffect(() => {
    if (step === null) return;
    box.current?.measureInWindow((_x, y) => setTop(y));
  }, [step, ready]);

  useEffect(() => {
    if (step === null || !ready) return;
    const near = items
      .map(itemKey)
      .filter(
        (key, i) =>
          !seen.has(key) &&
          nearScreen(top + (placed.positions[i]?.y ?? 0), heights[key] ?? 0, screen),
      );
    if (near.length) setSeen(new Set([...seen, ...near]));
  });

  return (
    <View
      ref={box}
      style={{ height: ready ? placed.height : undefined, marginBottom: space.s5 }}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
    >
      {items.map((item, i) => {
        let card: ReactNode = null;
        const style = {
          position: 'absolute' as const,
          width: colWidth,
          left: ready ? (placed.positions[i]?.x ?? 0) : 0,
          top: ready ? (placed.positions[i]?.y ?? 0) : 0,
          opacity: ready ? 1 : 0,
        };
        if (isNote(item)) {
          card = (
            <NoteCard
              note={item}
              handlers={handlers}
              conflicted={conflicted.has(item.id)}
              refused={refused.has(item.id)}
              place={placeOf?.(item)}
              onLayoutHeight={measuredNote}
              style={style}
            />
          );
        } else if (docs) {
          card = (
            <DocCard
              doc={item}
              handlers={docs.handlers}
              conflicted={docs.conflicted.has(item.id)}
              refused={docs.refused.has(item.id)}
              place={placeOf?.(item)}
              onLayoutHeight={measuredDoc}
              style={style}
            />
          );
        }
        const key = itemKey(item);
        return (
          <CardImages.Provider key={key} value={step === null || seen.has(key)}>
            {card}
          </CardImages.Provider>
        );
      })}
    </View>
  );
}
