import { StyleSheet, View } from 'react-native';
import { useForeground } from '../native/appState';
import { useTheme } from '../theme/theme';
import { Mark } from './Mark';

/**
 * While Cache is not in front, the app switcher's thumbnail would show a note. This covers
 * everything with the background and the mark until the app is active again; the lock decision runs
 * on return as usual.
 */
export function AppCover() {
  const foreground = useForeground();
  const { c } = useTheme();
  if (foreground) return null;
  return (
    <View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, styles.center, { backgroundColor: c.bg, zIndex: 100 }]}
    >
      <Mark />
    </View>
  );
}

const styles = StyleSheet.create({ center: { alignItems: 'center', justifyContent: 'center' } });
