import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Pressable,
  View,
  useWindowDimensions,
  type ScrollViewInstance,
} from 'react-native';
import { filterNotes, NO_FILTER, splitPinned, tagsInUse, type NoteFilter } from '@cache/core';
import { useStore } from '../../lib/store';
import { space } from '../../theme/theme';
import { useCalm } from '../../ui/motion';
import { makeStyles } from '../../theme/useStyles';
import { useInsets } from '../../ui/insets';
import { ScrollEdges, useScrollY } from '../../ui/ScrollEdges';
import { Txt } from '../../ui/Txt';
import { CaptureBar } from './CaptureBar';
import { Filters } from './Filters';
import { nav } from './noteNav';
import { NoteGrid } from './NoteGrid';
import { toggleSection, type Section } from './sectionRules';
import { useCapture } from './useCapture';
import { useCardHandlers } from './useCardHandlers';
import { useNotes } from './useNotes';
import { ViewLinks } from './ViewLinks';

const useStyles = makeStyles(({ c }) => ({
  root: { flex: 1, backgroundColor: c.bg },
}));

const Label = ({ children }: { children: string }) => (
  <Txt size={12} weight={500} tone="dim" style={{ marginBottom: space.s3, marginLeft: space.s1 }}>
    {children}
  </Txt>
);

const Nothing = () => (
  <Txt size={12} tone="dim" style={{ marginTop: space.s2 }}>
    Nothing here.
  </Txt>
);

/** Board 09: the capture bar, the filters, pinned first, and Archive and Trash below. */
export function NotesScreen() {
  const s = useStyles();
  const insets = useInsets();
  const { height } = useWindowDimensions();
  const calm = useCalm();
  const { notes, archive, trash } = useNotes();
  const { y, onScroll } = useScrollY();
  const handlers = useCardHandlers();
  const capture = useCapture();
  const { newNote } = useStore(nav);
  const { openBar } = capture;
  useEffect(() => {
    if (newNote > 0) openBar();
  }, [newNote, openBar]);
  const scroll = useRef<ScrollViewInstance>(null);
  const [filter, setFilter] = useState<NoteFilter>(NO_FILTER);
  const [section, setSection] = useState<Section | null>(null);
  const linksY = useRef(0);
  const listY = useRef(0);

  const tags = useMemo(() => tagsInUse(notes), [notes]);
  const shown = useMemo(() => filterNotes(notes, filter), [notes, filter]);
  const { pinned, rest } = useMemo(() => splitPinned(shown), [shown]);
  const filtered = filter.kind !== 'all' || filter.tag !== null;
  const side = section === 'archive' ? archive : trash;

  const toggle = useCallback(
    (clicked: Section) => {
      setSection((open) => toggleSection(open, clicked));
      // the label sits about halfway down once the items are in
      setTimeout(
        () =>
          scroll.current?.scrollTo({
            y: Math.max(listY.current + linksY.current - height / 2, 0),
            animated: !calm,
          }),
        80,
      );
    },
    [height, calm],
  );

  return (
    <View style={s.root}>
      <Animated.ScrollView
        ref={scroll}
        onScroll={onScroll}
        scrollEventThrottle={16}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingTop: insets.top + space.s2,
          paddingHorizontal: space.s4,
          paddingBottom: insets.bottom + 120,
        }}
      >
        <CaptureBar capture={capture} />
        <View
          style={{ opacity: capture.open ? 0.35 : 1 }}
          onLayout={(e) => (listY.current = e.nativeEvent.layout.y)}
        >
          <Filters filter={filter} tags={tags} onFilter={setFilter} />
          {pinned.length > 0 ? (
            <>
              <Label>Pinned</Label>
              <NoteGrid notes={pinned} handlers={handlers} />
              {rest.length > 0 ? <Label>Everything else</Label> : null}
              <NoteGrid notes={rest} handlers={handlers} />
            </>
          ) : (
            <NoteGrid notes={shown} handlers={handlers} />
          )}
          {filtered && shown.length === 0 ? <Nothing /> : null}
          <ViewLinks section={section} onToggle={toggle} onLayout={(v) => (linksY.current = v)} />
          {section ? (
            <View style={{ paddingTop: space.s2, opacity: 0.9 }}>
              <NoteGrid notes={side} handlers={handlers} />
              {side.length === 0 ? <Nothing /> : null}
            </View>
          ) : null}
          {capture.open ? (
            // a tap on the dimmed notes saves what is written, like a click elsewhere on the web
            <Pressable
              accessibilityLabel="Save the note"
              style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}
              onPress={() => capture.finish(false)}
            />
          ) : null}
        </View>
      </Animated.ScrollView>
      <ScrollEdges y={y} />
    </View>
  );
}
