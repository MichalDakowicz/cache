import { INTERVAL_DAYS, localOpenDays, type IntervalSetting, type Policy } from '@cache/core';
import { changePolicy, useDeviceState } from '../lock/deviceStore';
import { INTERVAL_LABEL, intervalHint } from './intervalText';
import { Row } from './Row';

function PolicySelect(props: {
  label: string;
  value: Policy;
  biometric: boolean;
  onChange: (value: Policy) => void;
}) {
  return (
    <select
      className="select"
      aria-label={props.label}
      value={props.value}
      onChange={(e) => props.onChange(e.target.value as Policy)}
    >
      <option value="none">Nothing</option>
      <option value="password">Password</option>
      {(props.biometric || props.value === 'biometric') && (
        <option value="biometric">Biometrics</option>
      )}
    </select>
  );
}

export function ThisComputerSection() {
  const { policy, biometricAvailable } = useDeviceState();

  return (
    <div className="set-group">
      <h2>This computer</h2>
      <p className="s dim set-lede">
        Each device decides for itself. Trust your home PC, keep the school laptop asking.
      </p>
      <Row title="Opening Cache" hint="What this computer asks for when Cache starts or locks.">
        <PolicySelect
          label="Opening Cache"
          value={policy.open}
          biometric={biometricAvailable}
          onChange={(open) => void changePolicy({ open })}
        />
      </Row>
      <Row title="Showing passwords and envs" hint="Asked again each time secrets lock.">
        <PolicySelect
          label="Showing passwords and envs"
          value={policy.secrets}
          biometric={biometricAvailable}
          onChange={(secrets) => void changePolicy({ secrets })}
        />
      </Row>
      <Row
        title="Ask for the password anyway every"
        hint={intervalHint(policy.passwordIntervalDays, localOpenDays(localStorage), Date.now())}
      >
        <select
          className="select"
          aria-label="Ask for the password anyway every"
          value={policy.passwordIntervalDays}
          onChange={(e) =>
            void changePolicy({
              passwordIntervalDays: (e.target.value === 'automatic'
                ? 'automatic'
                : Number(e.target.value)) as IntervalSetting,
            })
          }
        >
          {(['automatic', ...INTERVAL_DAYS] as IntervalSetting[]).map((d) => (
            <option key={d} value={d}>
              {INTERVAL_LABEL[d]}
            </option>
          ))}
        </select>
      </Row>
    </div>
  );
}
