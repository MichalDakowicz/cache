import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { tagsInUse } from '@cache/core';
import { addTagToBody, cleanTag } from '../../lib/addTag';
import { radius, space } from '../../theme/theme';
import { makeStyles } from '../../theme/useStyles';
import { Field } from '../../ui/Field';
import { Sheet } from '../../ui/Sheet';
import { Txt } from '../../ui/Txt';
import { noteTouch } from '../lock/activity';
import { useNotes } from './useNotes';
import * as actions from './noteActions';
import { bridgeFor, menus } from './noteNav';

const useStyles = makeStyles(({ c }) => ({
  body: { paddingHorizontal: space.s4, paddingBottom: space.s2, gap: space.s3 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s2 },
  chip: {
    height: 36,
    paddingHorizontal: space.s3,
    justifyContent: 'center',
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: c.line,
  },
}));

/** "Add tag…": a text field and the tags already in use as suggestions; return adds the typed one. */
export function TagSheet({ id }: { id: string | null }) {
  const s = useStyles();
  const { all } = useNotes();
  const note = all.find((n) => n.id === id) ?? null;
  const [text, setText] = useState('');
  const typed = cleanTag(text);
  const suggestions = useMemo(
    () =>
      tagsInUse(all)
        .filter((t) => !note?.tags.includes(t) && t.startsWith(typed))
        .slice(0, 12),
    [all, note, typed],
  );

  const close = () => {
    menus.set({ tag: null });
    setText('');
  };
  const add = (tag: string) => {
    if (note && cleanTag(tag)) {
      const live = bridgeFor(note.id);
      if (live) live.apply(addTagToBody(live.read(), tag));
      else actions.addTag(note, tag);
    }
    close();
  };

  return (
    <Sheet visible={note !== null} onClose={close} label="Add tag">
      <View style={s.body}>
        {suggestions.length > 0 ? (
          <View style={s.chips}>
            {suggestions.map((tag) => (
              <Pressable
                key={tag}
                accessibilityRole="button"
                style={s.chip}
                onPress={() => add(tag)}
              >
                <Txt size={13} tone="dim">
                  #{tag}
                </Txt>
              </Pressable>
            ))}
          </View>
        ) : null}
        <Field
          autoFocus
          value={text}
          onChangeText={(next) => {
            noteTouch();
            setText(next);
          }}
          placeholder="Tag"
          returnKeyType="done"
          onSubmitEditing={() => add(typed)}
        />
      </View>
    </Sheet>
  );
}
