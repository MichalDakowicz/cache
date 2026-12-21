import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '../../theme/theme';
import { noteTouch } from './activity';
import { LockedScreen } from './LockedScreen';
import { useLock } from './useLock';

/** Keeps the app mounted but out of reach (and out of the accessibility tree) while locked. */
export function LockGate({ children }: { children: ReactNode }) {
  const state = useLock();
  const { c } = useTheme();
  const hidden = state.phase !== 'open';

  return (
    // a touch anywhere is use: "Lock after" counts from the last one, in front or away
    <View style={styles.fill} onTouchStartCapture={() => state.phase === 'open' && noteTouch()}>
      <View
        style={styles.fill}
        importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
        pointerEvents={hidden ? 'none' : 'auto'}
      >
        {children}
      </View>
      {state.phase === 'locked' ? (
        <View style={styles.cover}>
          <LockedScreen state={state} />
        </View>
      ) : null}
      {state.phase === 'checking' ? (
        <View style={[styles.cover, { backgroundColor: c.bg }]} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  cover: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 },
});
