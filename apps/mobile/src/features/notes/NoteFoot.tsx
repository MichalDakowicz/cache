import { View } from 'react-native';
import { space } from '../../theme/theme';
import { useInsets } from '../../ui/insets';
import { Txt } from '../../ui/Txt';

/** The faint line under an open note: when it was saved, or why it was not. It has its own row, so nothing of the note runs under it. */
export function NoteFoot({ label }: { label: string }) {
  const insets = useInsets();
  return (
    <View
      pointerEvents="none"
      style={{
        paddingHorizontal: space.s4,
        paddingTop: space.s2,
        paddingBottom: insets.bottom + space.s5,
      }}
    >
      <Txt size={12} tone="faint">
        {label}
      </Txt>
    </View>
  );
}
