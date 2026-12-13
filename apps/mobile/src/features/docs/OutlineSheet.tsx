import { Pressable, ScrollView, useWindowDimensions } from 'react-native';
import type { OutlineItem } from '@cache/core';
import { space } from '../../theme/theme';
import { makeStyles } from '../../theme/useStyles';
import { Sheet } from '../../ui/Sheet';
import { Txt } from '../../ui/Txt';

const useStyles = makeStyles(({ ink }) => ({
  row: { height: 48, justifyContent: 'center', borderRadius: 10, paddingRight: space.s4 },
  on: { backgroundColor: ink(0.08) },
}));

interface Props {
  visible: boolean;
  items: OutlineItem[];
  /** The heading the caret is under, or -1. */
  current: number;
  onPick: (item: OutlineItem) => void;
  onClose: () => void;
}

/** Board 29: the headings as a bottom sheet, the current one marked, sub-headings indented. */
export function OutlineSheet({ visible, items, current, onPick, onClose }: Props) {
  const s = useStyles();
  // a long outline scrolls inside half the screen, like the workspace list
  const max = useWindowDimensions().height * 0.5;
  return (
    <Sheet visible={visible} onClose={onClose} label="Outline">
      <Txt
        size={12}
        tone="faint"
        style={{ paddingHorizontal: space.s4, paddingTop: space.s2, paddingBottom: space.s1 }}
      >
        Outline
      </Txt>
      <ScrollView style={{ maxHeight: max }} keyboardShouldPersistTaps="handled">
        {items.map((item, i) => (
          <Pressable
            key={item.line}
            accessibilityRole="menuitem"
            style={[s.row, { paddingLeft: space.s4 * item.level }, i === current && s.on]}
            onPress={() => onPick(item)}
          >
            <Txt size={14} tone={i === current ? 'text' : 'soft'} numberOfLines={1}>
              {item.text}
            </Txt>
          </Pressable>
        ))}
      </ScrollView>
    </Sheet>
  );
}
