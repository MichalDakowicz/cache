import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  BackHandler,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  TextInput,
  View,
  type HostInstance,
} from 'react-native';
import { editedLabel, type Note } from '@cache/core';
import { footLabel } from '../../lib/syncText';
import { useStore } from '../../lib/store';
import { font } from '../../theme/fonts';
import { space } from '../../theme/theme';
import { makeStyles } from '../../theme/useStyles';
import { Icon } from '../../ui/Icon';
import { useInsets } from '../../ui/insets';
import { useCalm } from '../../ui/motion';
import { Txt } from '../../ui/Txt';
import { isOpen } from '../lock/lockStore';
import { BodyEditor } from './BodyEditor';
import { closeNote, menus, nav } from './noteNav';
import { pin } from './noteActions';
import { useGrow } from './useGrow';
import { useNoteEditor } from './useNoteEditor';
import { useNotes } from './useNotes';

const useStyles = makeStyles(({ c }) => ({
  root: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: c.bg },
  fill: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 },
  bar: { height: 56, flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.s2 },
  icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  title: { padding: 0, margin: 0, marginTop: space.s2, marginBottom: space.s3, fontSize: 22 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: space.s5 },
  tag: {
    height: 28,
    paddingHorizontal: space.s3,
    justifyContent: 'center',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: c.line,
  },
  foot: { position: 'absolute', left: space.s4 },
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
  const { c, tint } = s.theme;
  const insets = useInsets();
  const { title, setTitle, editor, tags, elsewhere, flush } = useNoteEditor(note);
  const { conflicted, refused } = useNotes();
  const [focused, setFocused] = useState<number | null>(null);
  const addTag = useRef<HostInstance>(null);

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
    <Animated.View style={[s.root, animated]}>
      {note.tint ? (
        <View pointerEvents="none" style={[s.fill, { backgroundColor: tint(note.tint, 0.09) }]} />
      ) : null}
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, paddingTop: insets.top }}>
        <View style={s.bar}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back"
            style={s.icon}
            onPress={back}
          >
            <Icon name="back" />
          </Pressable>
          <View style={{ flex: 1 }} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={note.pinned ? 'Unpin' : 'Pin'}
            style={s.icon}
            onPress={() => pin(note)}
          >
            <Icon name="pin" color={note.pinned ? c.text : c.dim} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="More"
            style={s.icon}
            onPress={() => menus.set({ sheet: note.id })}
          >
            <Icon name="more" />
          </Pressable>
        </View>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            paddingHorizontal: space.s4,
            paddingBottom: insets.bottom + space.s8,
            flexGrow: 1,
          }}
        >
          <TextInput
            value={title}
            onChangeText={setTitle}
            multiline
            submitBehavior="submit"
            onSubmitEditing={() => editor.focusAt('start')}
            selectionColor={c.text}
            cursorColor={c.text}
            accessibilityLabel="Title"
            style={[s.title, { fontFamily: font(600), color: c.text, letterSpacing: -0.77 }]}
          />
          <BodyEditor editor={editor} focused={focused} onFocused={setFocused} />
          <View style={s.tags}>
            {tags.map((tag) => (
              <View key={tag} style={s.tag}>
                <Txt size={12} tone="dim">
                  #{tag}
                </Txt>
              </View>
            ))}
            <Pressable
              ref={addTag}
              accessibilityRole="button"
              accessibilityLabel="Add tag"
              style={[s.tag, { borderStyle: 'dashed' }]}
              onPress={() =>
                addTag.current?.measureInWindow((x, y, w, h) =>
                  menus.set({ tag: { id: note.id, from: { x, y, w, h } } }),
                )
              }
            >
              <Txt size={12} tone="dim">
                + tag
              </Txt>
            </Pressable>
          </View>
          <Pressable
            accessibilityLabel="Write"
            style={{ flexGrow: 1, minHeight: 80 }}
            onPress={() => editor.focusAt('end')}
          />
        </ScrollView>
        <View pointerEvents="none" style={[s.foot, { bottom: insets.bottom + space.s5 }]}>
          <Txt size={12} tone={conflicted.has(note.id) ? 'warn' : 'faint'}>
            {footLabel({
              conflicted: conflicted.has(note.id),
              refused: refused.has(note.id),
              elsewhere,
              edited: editedLabel(note.updatedAt),
            })}
          </Txt>
        </View>
      </KeyboardAvoidingView>
    </Animated.View>
  );
}
