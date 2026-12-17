import { Pressable, View } from 'react-native';
import type { Note } from '@cache/core';
import { space } from '../../theme/theme';
import { makeStyles } from '../../theme/useStyles';
import { Icon } from '../../ui/Icon';
import { pin } from './noteActions';
import { menus } from './noteNav';

const useStyles = makeStyles(() => ({
  bar: { height: 56, flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.s2 },
  icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
}));

/** The top bar of an open note: Back on the left, Add image, Pin and ⋯ on the right. */
export function NoteBar({
  note,
  onBack,
  onAddImage,
}: {
  note: Note;
  onBack: () => void;
  onAddImage: () => void;
}) {
  const s = useStyles();
  const { c } = s.theme;
  return (
    <View style={s.bar}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Back"
        style={s.icon}
        onPress={onBack}
      >
        <Icon name="back" />
      </Pressable>
      <View style={{ flex: 1 }} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Add image"
        style={s.icon}
        onPress={onAddImage}
      >
        <Icon name="image" color={c.dim} />
      </Pressable>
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
  );
}
