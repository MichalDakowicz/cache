import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Pressable,
  View,
  useWindowDimensions,
  type ScrollViewInstance,
} from 'react-native';
import {
  filterNotes,
  matchesDocFilter,
  NO_FILTER,
  selectDocView,
  splitPinned,
  tagsInUse,
  type InFolder,
  type NoteFilter,
  type Placed,
} from '@cache/core';
import { hasEverythingElse } from '../../lib/gridEntries';
import { placeLabel } from '../../lib/placeNames';
import { keepTag } from '../../lib/tagFilter';
import { useStore } from '../../lib/store';
import { space } from '../../theme/theme';
import { useCalm } from '../../ui/motion';
import { makeStyles } from '../../theme/useStyles';
import { useInsets } from '../../ui/insets';
import { toggleSection, type Section } from '@cache/core';
import { ScrollEdges, useScrollY } from '../../ui/ScrollEdges';
import { Txt } from '../../ui/Txt';
import { FolderChips } from '../folders/FolderChips';
import { useFolderBack } from '../folders/useFolderBack';
import { useDocCardHandlers } from '../docs/useDocCardHandlers';
import { useDocs } from '../docs/useDocs';
import { useCurrentWorkspace } from '../workspaces/useCurrentWorkspace';
import { CaptureBar } from './CaptureBar';
import { Filters } from './Filters';
import { nav, takeNewNote } from './noteNav';
import { SCROLL_STEP } from '../../lib/cardWindow';
import { ScrollStep } from './cardImages';
import { NoteGrid, type GridDocs } from './NoteGrid';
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
  const { all, live, folders, current, folder, level } = useCurrentWorkspace();
  useFolderBack();
  const [step, setStep] = useState(0);
  const { y, onScroll } = useScrollY((offset) => setStep(Math.floor(offset / SCROLL_STEP)));
  const handlers = useCardHandlers();
  const docHandlers = useDocCardHandlers();
  const docData = useDocs('notes');
  const capture = useCapture();
  const { newNote } = useStore(nav);
  const { openBar } = capture;
  // each ask from elsewhere opens the bar once, also when this screen mounts after it
  useEffect(() => {
    if (newNote !== 0 && takeNewNote()) openBar();
  }, [newNote, openBar]);
  const scroll = useRef<ScrollViewInstance>(null);
  const [filter, setFilter] = useState<NoteFilter>(NO_FILTER);
  const [section, setSection] = useState<Section | null>(null);
  const linksY = useRef(0);
  const listY = useRef(0);

  // the tags are shared, the chips are those of the notes and docs at the open level
  const inView = useMemo(() => level(notes), [notes, level]);
  const docsInView = useMemo(() => level(docData.docs), [docData.docs, level]);
  useEffect(() => setFilter(NO_FILTER), [current, folder]);
  const tags = useMemo(() => tagsInUse([...inView, ...docsInView]), [inView, docsInView]);
  // a tag whose chip left the row (its last note or doc moved away) stops filtering
  useEffect(() => setFilter((f) => keepTag(f, tags)), [tags]);
  const shown = useMemo(() => filterNotes(inView, filter), [inView, filter]);
  const shownDocs = useMemo(
    () => docsInView.filter((d) => matchesDocFilter(d, filter)),
    [docsInView, filter],
  );
  const gridDocs = useMemo<GridDocs>(
    () => ({
      docs: shownDocs,
      handlers: docHandlers,
      conflicted: docData.conflicted,
      refused: docData.refused,
    }),
    [shownDocs, docHandlers, docData.conflicted, docData.refused],
  );
  // Trash holds docs too, from every workspace; Archive holds none
  const trashDocs = useMemo(() => selectDocView(docData.all, 'trash'), [docData.all]);
  const sideDocs = useMemo<GridDocs | undefined>(
    () =>
      section === 'trash'
        ? {
            docs: trashDocs,
            handlers: docHandlers,
            conflicted: docData.conflicted,
            refused: docData.refused,
          }
        : undefined,
    [section, trashDocs, docHandlers, docData.conflicted, docData.refused],
  );
  const { pinned, rest } = useMemo(() => splitPinned(shown), [shown]);
  const filtered = filter.tag !== null;
  const side = section === 'archive' ? archive : trash;
  // Archive and Trash hold every workspace: each card says which one it came from
  const placeOf = useCallback(
    (n: Placed & InFolder) => placeLabel(n, all, live, folders),
    [all, live, folders],
  );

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
      <ScrollStep.Provider value={step}>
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
            <FolderChips />
            {pinned.length > 0 ? (
              <>
                <Label>Pinned</Label>
                <NoteGrid notes={pinned} handlers={handlers} />
                {hasEverythingElse(rest, shownDocs) ? <Label>Everything else</Label> : null}
                <NoteGrid notes={rest} docs={gridDocs} handlers={handlers} />
              </>
            ) : (
              <NoteGrid notes={shown} docs={gridDocs} handlers={handlers} />
            )}
            {filtered && shown.length === 0 && shownDocs.length === 0 ? <Nothing /> : null}
            <ViewLinks section={section} onToggle={toggle} onLayout={(v) => (linksY.current = v)} />
            {section ? (
              <View style={{ paddingTop: space.s2, opacity: 0.9 }}>
                <NoteGrid notes={side} docs={sideDocs} handlers={handlers} placeOf={placeOf} />
                {side.length === 0 && (sideDocs?.docs.length ?? 0) === 0 ? <Nothing /> : null}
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
      </ScrollStep.Provider>
      <ScrollEdges y={y} />
    </View>
  );
}
