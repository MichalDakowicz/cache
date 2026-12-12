import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { columnWidth, placeCards, type Note } from '@cache/core';
import { space } from '../../theme/theme';
import { NoteCard, type CardHandlers } from './NoteCard';
import { useNotes } from './useNotes';

const COLUMNS = 2;
const GAP = space.s2;

/** Two columns, each card to the shorter one: heights are measured, then `placeCards` decides. */
export function NoteGrid({
  notes,
  handlers,
  placeOf,
}: {
  notes: Note[];
  handlers: CardHandlers;
  /** The faint workspace name a card carries (Archive and Trash). */
  placeOf?: (note: Note) => string;
}) {
  const { conflicted } = useNotes();
  const [width, setWidth] = useState(0);
  const [heights, setHeights] = useState<Record<string, number>>({});

  const measured = useCallback((id: string, height: number) => {
    setHeights((current) =>
      Math.abs((current[id] ?? 0) - height) < 0.5 ? current : { ...current, [id]: height },
    );
  }, []);

  const colWidth = columnWidth(width, COLUMNS, GAP);
  const ready = width > 0 && notes.every((n) => (heights[n.id] ?? 0) > 0);
  const placed = placeCards(
    notes.map((n) => heights[n.id] ?? 0),
    COLUMNS,
    colWidth,
    GAP,
  );

  return (
    <View
      style={{ height: ready ? placed.height : undefined, marginBottom: space.s5 }}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
    >
      {notes.map((note, i) => (
        <NoteCard
          key={note.id}
          note={note}
          handlers={handlers}
          conflicted={conflicted.has(note.id)}
          place={placeOf?.(note)}
          onLayoutHeight={measured}
          style={{
            position: 'absolute',
            width: colWidth,
            left: ready ? (placed.positions[i]?.x ?? 0) : 0,
            top: ready ? (placed.positions[i]?.y ?? 0) : 0,
            opacity: ready ? 1 : 0,
          }}
        />
      ))}
    </View>
  );
}
