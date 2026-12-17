import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useWindowDimensions, View, type HostInstance } from 'react-native';
import { columnWidth, placeCards, type Note } from '@cache/core';
import { nearScreen } from '../../lib/cardWindow';
import { space } from '../../theme/theme';
import { CardImages, ScrollStep } from './cardImages';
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

  // Pictures mount once their card has come near the screen, and stay (shortcut: no unmount on the way back).
  const step = useContext(ScrollStep);
  const screen = useWindowDimensions().height;
  const box = useRef<HostInstance>(null);
  const [top, setTop] = useState(0);
  const [seen, setSeen] = useState<ReadonlySet<string>>(new Set());

  const colWidth = columnWidth(width, COLUMNS, GAP);
  const ready = width > 0 && notes.every((n) => (heights[n.id] ?? 0) > 0);
  const placed = placeCards(
    notes.map((n) => heights[n.id] ?? 0),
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
    const near = notes.filter(
      (n, i) =>
        !seen.has(n.id) &&
        nearScreen(top + (placed.positions[i]?.y ?? 0), heights[n.id] ?? 0, screen),
    );
    if (near.length) setSeen(new Set([...seen, ...near.map((n) => n.id)]));
  });

  return (
    <View
      ref={box}
      style={{ height: ready ? placed.height : undefined, marginBottom: space.s5 }}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
    >
      {notes.map((note, i) => (
        <CardImages.Provider key={note.id} value={step === null || seen.has(note.id)}>
          <NoteCard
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
        </CardImages.Provider>
      ))}
    </View>
  );
}
