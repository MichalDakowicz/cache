import { useMemo, useState } from 'react';
import { Animated, View } from 'react-native';
import { useInsets } from '../../ui/insets';
import { filterNotes, NO_FILTER, splitPinned, tagsInUse, type NoteFilter } from '@cache/core';
import { space } from '../../theme/theme';
import { makeStyles } from '../../theme/useStyles';
import { ScrollEdges, useScrollY } from '../../ui/ScrollEdges';
import { Txt } from '../../ui/Txt';
import { Filters } from './Filters';
import { NoteGrid } from './NoteGrid';
import { useNotes } from './useNotes';

const useStyles = makeStyles(({ c }) => ({
  root: { flex: 1, backgroundColor: c.bg },
}));

const Label = ({ children }: { children: string }) => (
  <Txt size={12} weight={500} tone="dim" style={{ marginBottom: space.s3, marginLeft: space.s1 }}>
    {children}
  </Txt>
);

/** Board 09, read-only: the capture bar, opening and menus come with the notes unit. */
export function NotesScreen() {
  const s = useStyles();
  const insets = useInsets();
  const { notes } = useNotes();
  const { y, onScroll } = useScrollY();
  const [filter, setFilter] = useState<NoteFilter>(NO_FILTER);

  const tags = useMemo(() => tagsInUse(notes), [notes]);
  const shown = useMemo(() => filterNotes(notes, filter), [notes, filter]);
  const { pinned, rest } = useMemo(() => splitPinned(shown), [shown]);
  const filtered = filter.kind !== 'all' || filter.tag !== null;

  return (
    <View style={s.root}>
      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={{
          paddingTop: insets.top + space.s2,
          paddingHorizontal: space.s4,
          paddingBottom: insets.bottom + 120,
        }}
      >
        <Filters filter={filter} tags={tags} onFilter={setFilter} />
        {pinned.length > 0 ? (
          <>
            <Label>Pinned</Label>
            <NoteGrid notes={pinned} />
            {rest.length > 0 ? <Label>Everything else</Label> : null}
            <NoteGrid notes={rest} />
          </>
        ) : (
          <NoteGrid notes={shown} />
        )}
        {filtered && shown.length === 0 ? (
          <Txt size={12} tone="dim" style={{ marginTop: space.s2 }}>
            Nothing here.
          </Txt>
        ) : null}
      </Animated.ScrollView>
      <ScrollEdges y={y} />
    </View>
  );
}
