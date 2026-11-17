import { Dimensions, StatusBar, useWindowDimensions } from 'react-native';

/** Gesture navigation draws a handle about this tall; three-button navigation is taller and shows in the difference. */
const MIN_BOTTOM = 24;

/**
 * Room to leave for the system bars (the app draws edge to edge). Without a native insets module:
 * the status bar height from Android, and the bottom as whatever the window lacks of the screen,
 * at least the gesture handle.
 */
export function useInsets(): { top: number; bottom: number } {
  const window = useWindowDimensions();
  const screen = Dimensions.get('screen');
  return {
    top: StatusBar.currentHeight ?? 24,
    bottom: Math.max(MIN_BOTTOM, Math.round(screen.height - window.height)),
  };
}
