import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useInsets } from '../../ui/insets';
import { normaliseServerAddress } from '@cache/core';
import { space } from '../../theme/theme';
import { Field, Hint } from '../../ui/Field';
import { GateFrame } from '../../ui/GateFrame';
import { Icon } from '../../ui/Icon';
import { Pill } from '../../ui/Pill';
import { Txt } from '../../ui/Txt';
import { ScanScreen } from './ScanScreen';
import { savedServer, type ConnectState } from './useConnect';

const FOOT = 'No account to make. One server, one password.';

/** Boards 01-06: the address, then the password; the scan fills the address and goes on. */
export function ConnectScreen({ connect }: { connect: ConnectState }) {
  const [step, setStep] = useState<'server' | 'password' | 'scan'>('server');
  const [server, setServer] = useState(() => savedServer() ?? '');
  const [password, setPassword] = useState('');
  const insets = useInsets();
  const connecting = connect.status === 'connecting';

  if (step === 'scan') {
    return (
      <ScanScreen
        onBack={() => setStep('server')}
        onAddress={(address) => {
          setServer(address);
          connect.clearErrors();
          setStep('password');
        }}
      />
    );
  }

  if (step === 'server') {
    return (
      <GateFrame
        title="Connect to your Cache"
        sub={
          connect.removed ? (
            <Txt
              size={13.5}
              tone="dim"
              lh={1.5}
              align="center"
              style={{ marginTop: space.s3, marginHorizontal: space.s2 }}
            >
              This phone was signed out from another device. Its copy of your notes was removed.
            </Txt>
          ) : (
            "Type your server's address and your password. You only do this once on this phone."
          )
        }
        footer={FOOT}
      >
        <Field
          label="Server"
          mono
          keyboard="url"
          value={server}
          placeholder="cache.example.com"
          onChangeText={(value) => {
            setServer(value);
            connect.clearErrors();
          }}
        >
          <Hint>The same address you open the web version on.</Hint>
        </Field>
        <View style={{ gap: space.s2 }}>
          <Pill
            label="Continue"
            variant="primary"
            size="lg"
            block
            disabled={normaliseServerAddress(server) === null}
            onPress={() => setStep('password')}
          />
          {connect.removed ? null : (
            <Pill
              label="Scan the code"
              variant="ghost"
              icon="qr"
              block
              style={{ marginTop: space.s3 }}
              onPress={() => setStep('scan')}
            />
          )}
        </View>
      </GateFrame>
    );
  }

  const submit = () => {
    if (connecting || !password) return;
    const typed = password;
    setPassword('');
    void connect.submit(server, typed);
  };

  return (
    <View style={{ flex: 1 }}>
      <GateFrame
        title="Connect to your Cache"
        sub={
          <Txt mono size={13} tone="dim" lh={1.5} align="center" style={{ marginTop: space.s2 }}>
            {server.replace(/^https?:\/\//i, '')}
          </Txt>
        }
        footer={FOOT}
      >
        <Field
          label="Password"
          secret
          autoFocus
          value={password}
          onChangeText={(value) => {
            setPassword(value);
            connect.clearErrors();
          }}
          onSubmitEditing={submit}
        >
          {connect.wrongPassword ? (
            <Hint error>That password doesn&apos;t match this instance.</Hint>
          ) : null}
          {connect.unreachable ? <Hint error>Can&apos;t reach the server.</Hint> : null}
          {connect.rateLimited ? <Hint error>Too many tries. Wait a minute.</Hint> : null}
        </Field>
        <Pill
          label={connecting ? 'Connecting' : 'Connect'}
          variant="primary"
          size="lg"
          block
          busy={connecting}
          onPress={submit}
        />
      </GateFrame>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Back"
        onPress={() => {
          setPassword('');
          connect.clearErrors();
          setStep('server');
        }}
        style={{
          position: 'absolute',
          left: space.s2,
          top: insets.top + space.s2,
          width: 44,
          height: 44,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon name="back" />
      </Pressable>
    </View>
  );
}
