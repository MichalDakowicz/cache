import {
  CLIPBOARD_CLEAR_SECONDS,
  LOCK_AFTER_MINUTES,
  SECRETS_OPEN_MINUTES,
  type DevicePolicy,
} from '@cache/core';
import { changePolicy } from '../lock/deviceStore';
import { clipboardClearLabel, lockAfterLabel, secretsOpenLabel } from './durationText';
import { Row } from './Row';

interface Props {
  title: string;
  field: 'lockAfterMinutes' | 'secretsOpenMinutes' | 'clipboardClearSeconds';
  value: number;
  options: readonly number[];
  label: (n: never) => string;
}

function DurationRow({ title, field, value, options, label }: Props) {
  return (
    <Row title={title}>
      <select
        className="select"
        aria-label={title}
        value={value}
        onChange={(e) => void changePolicy({ [field]: Number(e.target.value) })}
      >
        {options.map((n) => (
          <option key={n} value={n}>
            {label(n as never)}
          </option>
        ))}
      </select>
    </Row>
  );
}

/** Lock after, Secrets stay open for (hidden while secrets ask for nothing), Clear copied secrets after. */
export function DurationRows({ policy }: { policy: DevicePolicy }) {
  return (
    <>
      <DurationRow
        title="Lock after"
        field="lockAfterMinutes"
        value={policy.lockAfterMinutes}
        options={LOCK_AFTER_MINUTES}
        label={lockAfterLabel}
      />
      {policy.secrets !== 'none' && (
        <DurationRow
          title="Secrets stay open for"
          field="secretsOpenMinutes"
          value={policy.secretsOpenMinutes}
          options={SECRETS_OPEN_MINUTES}
          label={secretsOpenLabel}
        />
      )}
      <DurationRow
        title="Clear copied secrets after"
        field="clipboardClearSeconds"
        value={policy.clipboardClearSeconds}
        options={CLIPBOARD_CLEAR_SECONDS}
        label={clipboardClearLabel}
      />
    </>
  );
}
