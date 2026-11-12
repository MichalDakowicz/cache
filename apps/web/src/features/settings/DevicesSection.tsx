import { useDeviceState } from '../lock/deviceStore';
import { deviceSummary, lastSeenLabel } from './deviceText';
import { DeviceName } from './DeviceName';
import { PasswordRow } from './PasswordRow';
import { Row } from './Row';
import { useDevices } from './useDevices';

export function DevicesSection() {
  const { devices, signOut, rename } = useDevices();
  const { deviceId } = useDeviceState();
  const now = Date.now();

  return (
    <div className="set-group">
      <h2>Devices</h2>
      {[...(devices ?? [])]
        .sort((a, b) => Number(b.id === deviceId) - Number(a.id === deviceId))
        .map((d) => {
          const mine = d.id === deviceId;
          return (
            <Row
              key={d.id}
              title={
                <>
                  <DeviceName name={d.name} onRename={(name) => void rename(d.id, name)} />
                  {mine && <span className="dim set-note"> · this computer</span>}
                </>
              }
              hint={deviceSummary(d.policy, mine ? 'now' : lastSeenLabel(d.lastSeen, now))}
            >
              {!mine && (
                <button className="pill ghost" onClick={() => void signOut(d.id)}>
                  Sign out
                </button>
              )}
            </Row>
          );
        })}
      <PasswordRow />
    </div>
  );
}
