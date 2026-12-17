import { useRef, useState } from 'react';
import { Pressable, ScrollView, TextInput, View, type HostInstance } from 'react-native';
import type { Note } from '@cache/core';
import { font } from '../../theme/fonts';
import { space } from '../../theme/theme';
import { makeStyles } from '../../theme/useStyles';
import { useInsets } from '../../ui/insets';
import { Txt } from '../../ui/Txt';
import type { ImageOps } from '../images/types';
import { ImageAttach } from '../images/ImageAttach';
import { ImageHeader } from '../images/ImageHeader';
import { BodyEditor } from './BodyEditor';
import { menus } from './noteNav';
import type { useNoteEditor } from './useNoteEditor';
import { caretProps } from '../../theme/caretProps';

const useStyles = makeStyles(({ c }) => ({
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
}));

type Editor = ReturnType<typeof useNoteEditor>;

/** The title, the rows and the tags of an open note (board 11). */
export function NoteBody({ note, editor: e, ops }: { note: Note; editor: Editor; ops: ImageOps }) {
  const s = useStyles();
  const { c } = s.theme;
  const insets = useInsets();
  const [focused, setFocused] = useState<number | null>(null);
  const addTag = useRef<HostInstance>(null);
  const { title, setTitle, editor, tags, images, picks } = e;
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{
        paddingHorizontal: space.s4,
        paddingBottom: insets.bottom + space.s8,
        flexGrow: 1,
      }}
    >
      <ImageHeader images={images.head} ops={ops} />
      <TextInput
        value={title}
        onChangeText={setTitle}
        multiline
        submitBehavior="submit"
        onSubmitEditing={() => editor.focusAt('start')}
        {...caretProps(c)}
        accessibilityLabel="Title"
        style={[s.title, { fontFamily: font(600), color: c.text, letterSpacing: -0.77 }]}
      />
      <BodyEditor
        editor={editor}
        focused={focused}
        onFocused={setFocused}
        ops={ops}
        onPasteImage={picks.paste}
      />
      <ImageAttach images={images.attach} ops={ops} />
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
  );
}
