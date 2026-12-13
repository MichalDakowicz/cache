import { useCallback, useMemo, useState } from 'react';
import { View } from 'react-native';
import { columnWidth, placeCards, type Doc, type Note, type Placed } from '@cache/core';
import { gridItems, gridKey, isNote, itemKey } from '../../lib/gridEntries';
import { space } from '../../theme/theme';
import { DocCard, type DocCardHandlers } from '../docs/DocCard';
import { NoteCard, type CardHandlers } from './NoteCard';
import { useNotes } from './useNotes';

const COLUMNS = 2;
const GAP = space.s2;

/** The docs of a grid with what their cards need: the handlers and which ones wait for a choice. */
export interface GridDocs {
  docs: Doc[];
  handlers: DocCardHandlers;
  conflicted: ReadonlySet<string>;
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
  const { conflicted } = useNotes();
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

  const items = useMemo(() => gridItems(notes, docs?.docs ?? []), [notes, docs?.docs]);
  const colWidth = columnWidth(width, COLUMNS, GAP);
  const ready = width > 0 && items.every((n) => (heights[itemKey(n)] ?? 0) > 0);
  const placed = placeCards(
    items.map((n) => heights[itemKey(n)] ?? 0),
    COLUMNS,
    colWidth,
    GAP,
  );

  return (
    <View
      style={{ height: ready ? placed.height : undefined, marginBottom: space.s5 }}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
    >
      {items.map((item, i) => {
        const style = {
          position: 'absolute' as const,
          width: colWidth,
          left: ready ? (placed.positions[i]?.x ?? 0) : 0,
          top: ready ? (placed.positions[i]?.y ?? 0) : 0,
          opacity: ready ? 1 : 0,
        };
        if (isNote(item)) {
          return (
            <NoteCard
              key={itemKey(item)}
              note={item}
              handlers={handlers}
              conflicted={conflicted.has(item.id)}
              place={placeOf?.(item)}
              onLayoutHeight={measuredNote}
              style={style}
            />
          );
        }
        return docs ? (
          <DocCard
            key={itemKey(item)}
            doc={item}
            handlers={docs.handlers}
            conflicted={docs.conflicted.has(item.id)}
            place={placeOf?.(item)}
            onLayoutHeight={measuredDoc}
            style={style}
          />
        ) : null;
      })}
    </View>
  );
}
