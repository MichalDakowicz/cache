import { View } from 'react-native';
import { space } from '../../theme/theme';
import { useInsets } from '../../ui/insets';
import { Txt } from '../../ui/Txt';

/** The faint line under an open note: when it was saved, or why it was not. */
export function NoteFoot({ label }: { label: string }) {
  const insets = useInsets();
  return (
    <View
      pointerEvents="none"
      style={{ position: 'absolute', left: space.s4, bottom: insets.bottom + space.s5 }}
    >
      <Txt size={12} tone="faint">
        {label}
      </Txt>
    </View>
  );
}
