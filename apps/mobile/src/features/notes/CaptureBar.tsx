import { useEffect, useState } from 'react';
import { BackHandler, Pressable, TextInput, View } from 'react-native';
import { font } from '../../theme/fonts';
import { radius, space } from '../../theme/theme';
import { makeStyles } from '../../theme/useStyles';
import { Icon, type IconName } from '../../ui/Icon';
import { Pill } from '../../ui/Pill';
import { Txt } from '../../ui/Txt';
import { AddImageSheet } from '../images/AddImageSheet';
import { isOpen } from '../lock/lockStore';
import { BodyEditor } from './BodyEditor';
import type { Capture } from './useCapture';
import { caretProps } from '../../theme/caretProps';

const useStyles = makeStyles(({ c }) => ({
  bar: {
    marginBottom: space.s4,
    borderRadius: 28,
    backgroundColor: c.glass.replace('rgb(', 'rgba(').replace(')', ',0.7)'),
    borderWidth: 1,
    borderColor: c.lineHi,
  },
  open: { borderRadius: radius.r3, elevation: 10 },
  row: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s2,
    paddingLeft: space.s5,
    paddingRight: space.s2,
  },
  body: { paddingHorizontal: space.s5, minHeight: 96, paddingBottom: space.s2 },
  tools: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    padding: space.s2,
    borderTopWidth: 1,
    borderTopColor: c.line,
  },
  icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
}));

/** Board 10: the capture bar at the top of Notes. It opens where it is, and a pause saves nothing empty. */
export function CaptureBar({ capture }: { capture: Capture }) {
  const s = useStyles();
  const { c } = s.theme;
  const { open, finish } = capture;
  const [focused, setFocused] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    if (!open) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      // behind the lock, or under another screen, Back is not for this bar
      if (!isOpen()) return false;
      finish(true);
      return true;
    });
    return () => sub.remove();
  }, [open, finish]);

  const tool = (name: IconName, label: string, onPress: () => void, on = false) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      style={s.icon}
      onPress={onPress}
    >
      <Icon name={name} color={on ? c.text : c.dim} />
    </Pressable>
  );

  if (!open) {
    return (
      <View style={[s.bar, s.row]}>
        {capture.images.layer}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="New note"
          style={{ flex: 1, height: 56, justifyContent: 'center' }}
          onPress={capture.openBar}
        >
          <Txt size={15} tone="faint">
            Write it down…
          </Txt>
        </Pressable>
        {tool('list', 'Checklist', capture.makeChecklist)}
        {tool('doc', 'Start a doc', capture.startDoc)}
      </View>
    );
  }
  return (
    <View style={[s.bar, s.open]}>
      {capture.images.layer}
      <View style={s.row}>
        <TextInput
          value={capture.title}
          onChangeText={capture.setTitle}
          autoFocus={capture.focusTitle}
          placeholder="Write it down…"
          placeholderTextColor={c.faint}
          {...caretProps(c)}
          submitBehavior="submit"
          accessibilityLabel="New note"
          onSubmitEditing={() => capture.editor.focusAt('start')}
          style={{ flex: 1, padding: 0, fontSize: 15, fontFamily: font(600), color: c.text }}
        />
      </View>
      <View style={s.body}>
        <BodyEditor
          editor={capture.editor}
          focused={focused}
          onFocused={setFocused}
          size={14}
          ops={capture.images.ops}
          onPasteImage={capture.images.paste}
        />
      </View>
      <View style={s.tools}>
        {tool('pin', 'Pin', capture.togglePin, capture.pinned)}
        {tool('tag', 'Tag', capture.editor.tag)}
        {tool('image', 'Add image', () => setAdding(true))}
        {tool('list', 'Checklist', capture.makeChecklist)}
        {tool('doc', 'Start a doc', capture.startDoc)}
        <View style={{ flex: 1 }} />
        <Pill label="Done" onPress={() => finish(true)} />
      </View>
      <AddImageSheet
        visible={adding}
        onClose={() => setAdding(false)}
        onChoose={(source) => {
          setAdding(false);
          void capture.images.choose(source);
        }}
      />
    </View>
  );
}
