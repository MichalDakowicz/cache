import { useStore } from '../../lib/store';
import { deviceSummary, lastSeenLabel } from '../../lib/deviceText';
import { Pill } from '../../ui/Pill';
import { SetGroup, SetRow } from '../../ui/SetRow';
import { Txt } from '../../ui/Txt';
import { deviceStore } from '../device/deviceState';
import { PasswordRow } from './PasswordRow';
import { useDevices } from './useDevices';

/** Board 22: this phone first, the others with Sign out, then the password. */
export function DevicesSection() {
  const { devices, signOut } = useDevices();
  const { deviceId } = useStore(deviceStore);
  const now = Date.now();

  return (
    <SetGroup title="Devices">
      {[...(devices ?? [])]
        .sort((a, b) => Number(b.id === deviceId) - Number(a.id === deviceId))
        .map((d) => {
          const mine = d.id === deviceId;
          return (
            <SetRow
              key={d.id}
              title={
                <Txt size={14}>
                  {d.name}
                  {mine ? (
                    <Txt size={12.5} tone="dim">
                      {' '}
                      · this phone
                    </Txt>
                  ) : null}
                </Txt>
              }
              hint={deviceSummary(d.policy, mine ? 'now' : lastSeenLabel(d.lastSeen, now))}
            >
              {mine ? null : (
                <Pill label="Sign out" variant="ghost" onPress={() => void signOut(d.id)} />
              )}
            </SetRow>
          );
        })}
      <PasswordRow />
    </SetGroup>
  );
}
