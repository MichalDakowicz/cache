import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { generatePassword } from '@cache/core';
import { MISMATCH_TEXT, WEAK_TEXT, WRONG_TEXT, isWeak } from '../../lib/passwordChange';
import { radius, space } from '../../theme/theme';
import { Field, Hint } from '../../ui/Field';
import { Icon } from '../../ui/Icon';
import { Pill } from '../../ui/Pill';
import { Sheet } from '../../ui/Sheet';
import { Txt } from '../../ui/Txt';
import { useTheme } from '../../theme/theme';
import { usePasswordChange } from './usePasswordChange';

interface Props {
  visible: boolean;
  onClose: () => void;
}

/** The vault's generator in small: one password, another one, and Use. Gone with the sheet. */
function Generator({ onUse }: { onUse: (password: string) => void }) {
  const { c, ink } = useTheme();
  const [value, setValue] = useState(() => generatePassword().value);
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.s2,
        padding: space.s3,
        borderRadius: radius.r2,
        backgroundColor: ink(0.04),
        borderWidth: 1,
        borderColor: c.line,
      }}
    >
      <Txt mono size={13} style={{ flex: 1 }} selectable={false}>
        {value}
      </Txt>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Another one"
        style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
        onPress={() => setValue(generatePassword().value)}
      >
        <Icon name="refresh" />
      </Pressable>
      <Pill label="Use" variant="primary" onPress={() => onUse(value)} />
    </View>
  );
}

/** Everything typed lives in here, and the Sheet mounts it per opening: it is gone with the sheet. */
function ChangePasswordForm({ onClose }: { onClose: () => void }) {
  const p = usePasswordChange(onClose);
  const { c } = useTheme();
  const [generating, setGenerating] = useState(false);
  const cancel = () => {
    if (!p.busy) onClose();
  };
  const mismatch = p.checked && p.next !== p.again;

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      style={{ maxHeight: 560 }}
      contentContainerStyle={{ paddingHorizontal: space.s4, paddingTop: space.s2, gap: space.s4 }}
    >
      <Txt size={20} weight={600} heading>
        Change password
      </Txt>
      <Field label="Current password" secret value={p.current} onChangeText={p.typeCurrent}>
        {p.failure === 'wrong-password' ? <Hint error>{WRONG_TEXT}</Hint> : null}
      </Field>
      <Field
        label="New password"
        secret
        autoComplete="new-password"
        value={p.next}
        onChangeText={p.setNext}
        actions={[
          { icon: 'dice', label: 'Generate a new one', onPress: () => setGenerating((g) => !g) },
        ]}
      >
        {isWeak(p.next) ? (
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: space.s2,
              marginTop: space.s3,
            }}
          >
            <Icon name="warn" size={16} color={c.warn} />
            <Txt size={13} tone="warn">
              {WEAK_TEXT}
            </Txt>
          </View>
        ) : null}
      </Field>
      {generating ? (
        <Generator
          onUse={(password) => {
            p.fillGenerated(password);
            setGenerating(false);
          }}
        />
      ) : null}
      <Field
        label="New password again"
        secret
        autoComplete="new-password"
        value={p.again}
        onChangeText={p.setAgain}
      >
        {mismatch ? <Hint error>{MISMATCH_TEXT}</Hint> : null}
      </Field>
      <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: space.s2 }}>
        <Pill label="Cancel" variant="ghost" disabled={p.busy} onPress={cancel} />
        <Pill label="Change" variant="primary" busy={p.busy} onPress={() => void p.submit()} />
      </View>
    </ScrollView>
  );
}

export function ChangePasswordSheet({ visible, onClose }: Props) {
  return (
    <Sheet visible={visible} onClose={onClose} label="Change password">
      <ChangePasswordForm onClose={onClose} />
    </Sheet>
  );
}
