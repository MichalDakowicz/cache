import { useEffect } from 'react';
import { View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { shareView } from '../../lib/shareText';
import { useStore } from '../../lib/store';
import { useForeground } from '../../native/appState';
import { useTheme } from '../../theme/theme';
import { noteTouch } from '../lock/activity';
import { LockedScreen } from '../lock/LockedScreen';
import { lockStore } from '../lock/lockStore';
import { ShareCard } from './ShareCard';
import { watchShareKeyboard } from './shareKeyboard';
import { useShare } from './useShare';
import { useShareSession } from './useShareSession';

/** The root of the share window: nothing until signed in, the lock if due, the card. */
export function ShareRoot() {
  const { scheme } = useTheme();
  const connected = useShareSession();
  const { state } = useStore(lockStore);
  const view = shareView(connected, state.phase);
  const share = useShare();
  const front = useForeground();
  useEffect(watchShareKeyboard, []);
  if (view === 'nothing') return null;
  return (
    // away from the front it is not drawn, so it cannot flash before the lock is decided
    <View
      // at full opacity a plain View is flattened away: the field moves and loses focus and keyboard
      collapsable={false}
      style={{ flex: 1, opacity: front ? 1 : 0 }}
      onTouchStartCapture={() => state.phase === 'open' && noteTouch()}
    >
      {view === 'lock' && state.phase === 'locked' ? (
        <>
          <LockedScreen state={state} />
          <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
        </>
      ) : (
        <ShareCard {...share} />
      )}
    </View>
  );
}
