import type { RefObject } from 'react';
import { ScrollView, View } from 'react-native';
import { effectiveIntervalDays, localOpenDays, type UnlockResult } from '@cache/core';
import { secretsWindowLine } from '../../lib/durationText';
import { reaskLine } from '../../lib/reask';
import { keyValue } from '../../native/storage';
import { space } from '../../theme/theme';
import { makeStyles } from '../../theme/useStyles';
import { Field } from '../../ui/Field';
import { Icon } from '../../ui/Icon';
import { useInsets } from '../../ui/insets';
import { Pill } from '../../ui/Pill';
import { Txt } from '../../ui/Txt';
import { useAfterDelay } from '../../ui/useAfterDelay';
import { useKeyboardUp } from '../../ui/useKeyboardUp';
import { currentPolicy } from '../device/deviceState';
import { passwordDue } from '../lock/lockStore';
import type { SecretsGate } from './useSecretsGate';
import { useSecretsLocked } from './useSecretsLocked';

const FAILURE: Record<Exclude<UnlockResult, 'ok'>, string> = {
  'wrong-password': "That password doesn't match this instance.",
  unreachable: "Can't reach the server.",
  'rate-limited': 'Too many tries. Wait a minute.',
  'vault-broken':
    "The vault couldn't be opened with this password. Run scripts/setup-owner.mjs on the server to recover.",
};

const useStyles = makeStyles(({ c, ink }) => ({
  root: { flex: 1, backgroundColor: c.bg },
  content: { flexGrow: 1, paddingHorizontal: space.s5 },
  icon: {
    alignSelf: 'center',
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: ink(0.06),
    marginBottom: space.s5,
  },
  form: { marginTop: space.s5, gap: space.s3 },
}));

/** Boards 59 to 61 and 79: the Vault and Envs share it, and the dock stays. */
export function SecretsLocked({
  gate,
  prompted,
}: {
  gate: SecretsGate;
  prompted: RefObject<boolean>;
}) {
  const s = useStyles();
  const insets = useInsets();
  const keyboard = useKeyboardUp();
  const f = useSecretsLocked(gate, prompted);
  const spinning = useAfterDelay(f.busy);
  if (gate.restoring) return <View style={s.root} />;

  const policy = currentPolicy();
  const reask = passwordDue()
    ? reaskLine(
        effectiveIntervalDays(policy.passwordIntervalDays, localOpenDays(keyValue), Date.now()),
        policy.secrets === 'biometric',
      )
    : null;

  return (
    <View style={s.root}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          s.content,
          keyboard
            ? { paddingTop: insets.top + space.s7, paddingBottom: space.s4 }
            : {
                justifyContent: 'center',
                paddingTop: insets.top,
                paddingBottom: insets.bottom + space.s7 * 2,
              },
        ]}
      >
        <View style={s.icon}>
          <Icon name="lock" size={24} color={s.theme.c.soft} />
        </View>
        <Txt size={28} weight={600} heading align="center">
          Vault is locked
        </Txt>
        <Txt size={13.5} tone="dim" lh={1.5} align="center" style={{ marginTop: space.s2 }}>
          {"Confirm it's you to see passwords and env values."}
          {gate.policy === 'none' ? '' : ` ${secretsWindowLine(policy.secretsOpenMinutes)}`}
        </Txt>
        {reask ? (
          <Txt size={13.5} tone="dim" lh={1.5} align="center" style={{ marginTop: space.s4 }}>
            {reask}
          </Txt>
        ) : null}
        <View style={s.form}>
          {gate.method === 'biometric' ? (
            <>
              <Pill
                label="Use fingerprint"
                variant="primary"
                size="lg"
                icon="finger"
                block
                onPress={() => void f.fingerprint()}
              />
              <Txt size={12} tone="faint" align="center">
                or
              </Txt>
            </>
          ) : null}
          <Field
            placeholder="Password"
            secret
            eye={false}
            busy={spinning}
            // not behind the app's own lock screen
            autoFocus={gate.method !== 'biometric' && gate.ready}
            returnKeyType="go"
            value={f.password}
            onChangeText={f.change}
            onSubmitEditing={() => void f.submit()}
          />
          {f.result ? (
            <Txt size={12} tone="warn" lh={1.4} align="center" style={{ marginTop: space.s1 }}>
              {FAILURE[f.result]}
            </Txt>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}
