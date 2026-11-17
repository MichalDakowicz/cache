import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { connectionHint } from '../../lib/connectionText';
import { disconnectHint } from '../../lib/disconnectText';
import { useStore } from '../../lib/store';
import { useOnline } from '../../native/network';
import { radius } from '../../theme/theme';
import { Pill } from '../../ui/Pill';
import { SetGroup, SetRow } from '../../ui/SetRow';
import { Txt } from '../../ui/Txt';
import { savedServer } from '../connect/useConnect';
import { deviceStore } from '../device/deviceState';
import { useWaiting } from '../sync/useWaiting';
import { useTheme } from '../../theme/theme';
import { DisconnectSheet } from './DisconnectSheet';
import { useDisconnect } from './useDisconnect';

// "synced 5 min ago" should not go stale while Settings stays open
const TICK_MS = 30_000;

function useNow(): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(timer);
  }, []);
  return now;
}

/** Board 21: the address, how fresh it is, whether the phone is online, and Disconnect. */
export function ConnectionSection() {
  const { c } = useTheme();
  const { createdAt, contactAt } = useStore(deviceStore);
  const online = useOnline();
  const now = useNow();
  const waiting = useWaiting();
  const disconnect = useDisconnect();
  const offline = !online;
  const hint = connectionHint({ since: createdAt, offline, lastSyncedAt: contactAt, now });

  return (
    <SetGroup title="Connection">
      <SetRow
        title={
          <Txt mono size={13}>
            {savedServer() ?? ''}
          </Txt>
        }
        hint={hint}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View
            style={{
              width: 6,
              height: 6,
              borderRadius: radius.pill,
              backgroundColor: offline ? c.faint : c.good,
            }}
          />
          <Txt size={12.5} tone="dim">
            {offline ? 'Offline' : 'Online'}
          </Txt>
        </View>
      </SetRow>
      <SetRow title="Disconnect this phone" hint={disconnectHint(waiting)}>
        <Pill label="Disconnect" variant="ghost" warn onPress={disconnect.request} />
      </SetRow>
      <DisconnectSheet
        pending={disconnect.pending}
        onCopy={() => void disconnect.copy()}
        onCancel={disconnect.cancel}
        onDisconnect={disconnect.confirm}
      />
    </SetGroup>
  );
}
