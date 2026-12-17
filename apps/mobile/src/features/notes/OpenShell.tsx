import { useEffect, type ReactNode } from 'react';
import { Animated, BackHandler, KeyboardAvoidingView, View } from 'react-native';
import type { Tint } from '@cache/core';
import { makeStyles } from '../../theme/useStyles';
import { useInsets } from '../../ui/insets';
import { ConflictView } from '../conflict/ConflictView';
import type { SplitData } from '../conflict/useSplit';
import { isOpen } from '../lock/lockStore';
import { screenTouch } from './touch';

const useStyles = makeStyles(({ c }) => ({
  root: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: c.bg },
  fill: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 },
}));

interface Props {
  animated: object;
  tint: Tint | null;
  /** The two versions waiting for a choice: shown in place of the page. */
  split: SplitData | null;
  /** Saves and closes. */
  onBack: () => void;
  children: ReactNode;
}

/** The full-screen surface of an open note or doc: grows from its card, swaps to the conflict view, Back saves. */
export function OpenShell({ animated, tint: tinted, split, onBack, children }: Props) {
  const s = useStyles();
  const { tint } = s.theme;
  const insets = useInsets();

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      // behind the lock Back is the lock screen's: this is not to be saved or closed from it
      if (!isOpen()) return false;
      onBack();
      return true;
    });
    return () => sub.remove();
  }, [onBack]);

  return (
    <Animated.View
      style={[s.root, animated]}
      // a finger on the screen keeps what the other device wrote from swapping in under it
      onTouchStart={(e) => screenTouch.down(e.nativeEvent.touches.length)}
      onTouchEnd={(e) => screenTouch.up(e.nativeEvent.touches.length)}
      onTouchCancel={screenTouch.clear}
    >
      {tinted ? (
        <View pointerEvents="none" style={[s.fill, { backgroundColor: tint(tinted, 0.09) }]} />
      ) : null}
      {split ? (
        <ConflictView data={split} onBack={onBack} />
      ) : (
        <KeyboardAvoidingView behavior="padding" style={{ flex: 1, paddingTop: insets.top }}>
          {children}
        </KeyboardAvoidingView>
      )}
    </Animated.View>
  );
}
