import { useCallback, useEffect, useState } from 'react';
import { Animated, BackHandler, KeyboardAvoidingView, View } from 'react-native';
import { editedLabel, type Note } from '@cache/core';
import { footLabel } from '../../lib/syncText';
import { AddImageSheet } from '../images/AddImageSheet';
import { noteHost, useImageOps } from '../images/useImageOps';
import { useStore } from '../../lib/store';
import { makeStyles } from '../../theme/useStyles';
import { useInsets } from '../../ui/insets';
import { useCalm } from '../../ui/motion';
import { ConflictView } from '../conflict/ConflictView';
import { useSplit } from '../conflict/useSplit';
import { isOpen } from '../lock/lockStore';
import { closeNote, nav } from './noteNav';
import { NoteBar } from './NoteBar';
import { NoteBody } from './NoteBody';
import { NoteFoot } from './NoteFoot';
import { screenTouch } from './touch';
import { useGrow } from './useGrow';
import { useNoteEditor } from './useNoteEditor';
import { useNotes } from './useNotes';

const useStyles = makeStyles(({ c }) => ({
  root: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: c.bg },
  fill: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 },
}));

/** Board 11: the note full screen. Back saves and shrinks it into its card. */
export function NoteScreen() {
  const { openId, from } = useStore(nav);
  const { all, loaded } = useNotes();
  const note = all.find((n) => n.id === openId) ?? null;
  // the last note shown stays while the screen shrinks away, whatever happens to its row
  const [shown, setShown] = useState<Note | null>(null);
  if (note && note !== shown) setShown(note);
  const { go, style } = useGrow(from, useCalm());

  useEffect(() => {
    if (openId) go(1);
    else if (shown) go(0, () => setShown(null));
  }, [openId]);

  useEffect(() => {
    if (openId && loaded && !note) closeNote();
  }, [openId, loaded, note]);

  if (!shown) return null;
  return <Opened key={shown.id} note={note ?? shown} animated={style} />;
}

function Opened({ note, animated }: { note: Note; animated: object }) {
  const s = useStyles();
  const { tint } = s.theme;
  const insets = useInsets();
  const editor = useNoteEditor(note);
  const { refused } = useNotes();
  const split = useSplit(note);
  const { flush } = editor;
  const { ops, layer } = useImageOps(noteHost(note));
  const [adding, setAdding] = useState(false);

  const back = useCallback(() => {
    void flush();
    closeNote();
  }, [flush]);
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      // behind the lock Back is the lock screen's: this note is not to be saved or closed from it
      if (!isOpen()) return false;
      back();
      return true;
    });
    return () => sub.remove();
  }, [back]);

  return (
    <Animated.View
      style={[s.root, animated]}
      // a finger on the screen keeps what the other device wrote from swapping in under it
      onTouchStart={(e) => screenTouch.down(e.nativeEvent.touches.length)}
      onTouchEnd={(e) => screenTouch.up(e.nativeEvent.touches.length)}
      onTouchCancel={screenTouch.clear}
    >
      {note.tint ? (
        <View pointerEvents="none" style={[s.fill, { backgroundColor: tint(note.tint, 0.09) }]} />
      ) : null}
      {split ? (
        <ConflictView data={split} onBack={back} />
      ) : (
        <KeyboardAvoidingView behavior="padding" style={{ flex: 1, paddingTop: insets.top }}>
          <NoteBar note={note} onBack={back} onAddImage={() => setAdding(true)} />
          <NoteBody note={note} editor={editor} ops={ops} />
          <NoteFoot
            label={footLabel({
              refused: refused.has(note.id),
              elsewhere: editor.elsewhere,
              edited: editedLabel(note.updatedAt),
            })}
          />
        </KeyboardAvoidingView>
      )}
      {layer}
      <AddImageSheet
        visible={adding}
        onClose={() => setAdding(false)}
        onChoose={(source) => {
          setAdding(false);
          void editor.picks.choose(source);
        }}
      />
    </Animated.View>
  );
}
