import { StyleSheet, type TextStyle, type ViewStyle } from 'react-native';
import { useTheme, type Theme } from './theme';

type Style = ViewStyle & TextStyle;

/** Styles built once per theme from the tokens, then reused. */
export function makeStyles<K extends string>(factory: (theme: Theme) => Record<K, Style>) {
  const cache = new Map<Theme['scheme'], Record<K, Style>>();
  return function useStyles(): Record<K, Style> & { theme: Theme } {
    const theme = useTheme();
    let styles = cache.get(theme.scheme);
    if (!styles) {
      styles = StyleSheet.create(factory(theme)) as Record<K, Style>;
      cache.set(theme.scheme, styles);
    }
    return { ...styles, theme };
  };
}
