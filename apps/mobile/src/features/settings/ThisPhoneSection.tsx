import { useCallback, useState } from 'react';
import {
  CLIPBOARD_CLEAR_SECONDS,
  INTERVAL_DAYS,
  LOCK_AFTER_MINUTES,
  OFFLINE_LIMIT_DAYS,
  SECRETS_OPEN_MINUTES,
  localOpenDays,
  type IntervalSetting,
  type OfflineLimitDays,
  type Policy,
} from '@cache/core';
import {
  clipboardClearLabel,
  lockAfterLabel,
  offlineLimitLabel,
  secretsOpenLabel,
} from '../../lib/durationText';
import { policyLabel } from '../../lib/deviceText';
import { INTERVAL_LABEL, intervalHint } from '../../lib/intervalText';
import { useStore } from '../../lib/store';
import { keyValue } from '../../native/storage';
import { SetGroup } from '../../ui/SetRow';
import { deviceStore } from '../device/deviceState';
import { changePolicy } from '../device/policy';
import { applySecretsPolicy, changeSecretsPolicy } from '../secrets/policyChange';
import { ConfirmItsYouSheet } from './ConfirmItsYouSheet';
import { PickerRow } from './PickerRow';

const intervalChoices = (['automatic', ...INTERVAL_DAYS] as IntervalSetting[]).map((value) => ({
  value,
  label: INTERVAL_LABEL[value] ?? String(value),
}));

const labelled = <T extends number>(values: readonly T[], label: (v: T) => string) =>
  values.map((value) => ({ value, label: label(value) }));

/** Board 21, 22 and 24: what this phone asks for, and how long it keeps things open. */
export function ThisPhoneSection() {
  const { policy, biometricAvailable } = useStore(deviceStore);
  // a change waiting for "Confirm it's you"
  const [pending, setPending] = useState<
    { offlineLimitDays: OfflineLimitDays } | { secrets: Policy } | null
  >(null);

  const confirmed = useCallback(async () => {
    if (pending) {
      if ('secrets' in pending) await applySecretsPolicy(pending.secrets, null);
      else await changePolicy(pending);
    }
    setPending(null);
  }, [pending]);

  const pickSecrets = async (secrets: Policy) => {
    // a Keystore that fails to read is no proof: the password is
    const done = await changeSecretsPolicy(secrets).catch(() => 'needs-password' as const);
    if (done === 'needs-password') setPending({ secrets });
  };

  const policyChoices = (current: Policy) =>
    (['none', 'password', 'biometric'] as const)
      // the fingerprint is offered only when this phone has one enrolled (or already uses it)
      .filter((p) => p !== 'biometric' || biometricAvailable || current === 'biometric')
      .map((value) => ({ value, label: policyLabel(value) }));

  return (
    <SetGroup
      title="This phone"
      lede="Each device decides for itself. Trust your home PC, keep the school laptop asking."
    >
      <PickerRow
        title="Opening Cache"
        hint="What this phone asks for when Cache starts or locks."
        value={policy.open}
        choices={policyChoices(policy.open)}
        onPick={(open) => void changePolicy({ open })}
      />
      <PickerRow
        title="Showing passwords and envs"
        hint="Asked again each time secrets lock."
        value={policy.secrets}
        choices={policyChoices(policy.secrets)}
        onPick={(secrets) => void pickSecrets(secrets)}
      />
      <PickerRow
        title="Ask for the password anyway every"
        hint={intervalHint(policy.passwordIntervalDays, localOpenDays(keyValue), Date.now())}
        value={policy.passwordIntervalDays}
        choices={intervalChoices}
        onPick={(passwordIntervalDays) => void changePolicy({ passwordIntervalDays })}
      />
      {/* any change waits for the password: a longer limit loosens what a stolen phone can do offline */}
      <PickerRow
        title="Offline for longer than"
        hint="Secrets ask for the password once this phone hasn't reached your server this long."
        value={policy.offlineLimitDays}
        choices={labelled(OFFLINE_LIMIT_DAYS, offlineLimitLabel)}
        onPick={(offlineLimitDays) => setPending({ offlineLimitDays })}
      />
      <ConfirmItsYouSheet
        visible={pending !== null}
        onCancel={() => setPending(null)}
        onConfirmed={confirmed}
      />
      <PickerRow
        title="Lock after"
        value={policy.lockAfterMinutes}
        choices={labelled(LOCK_AFTER_MINUTES, lockAfterLabel)}
        onPick={(lockAfterMinutes) => void changePolicy({ lockAfterMinutes })}
      />
      {policy.secrets !== 'none' ? (
        <PickerRow
          title="Secrets stay open for"
          value={policy.secretsOpenMinutes}
          choices={labelled(SECRETS_OPEN_MINUTES, secretsOpenLabel)}
          onPick={(secretsOpenMinutes) => void changePolicy({ secretsOpenMinutes })}
        />
      ) : null}
      <PickerRow
        title="Clear copied secrets after"
        value={policy.clipboardClearSeconds}
        choices={labelled(CLIPBOARD_CLEAR_SECONDS, clipboardClearLabel)}
        onPick={(clipboardClearSeconds) => void changePolicy({ clipboardClearSeconds })}
      />
    </SetGroup>
  );
}
