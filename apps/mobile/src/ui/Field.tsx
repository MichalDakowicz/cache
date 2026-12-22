import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, TextInput, View, type TextInputProps } from 'react-native';
import { radius, space } from '../theme/theme';
import { caretProps } from '../theme/caretProps';
import { font } from '../theme/fonts';
import { makeStyles } from '../theme/useStyles';
import { Icon, type IconName } from './Icon';
import { Txt } from './Txt';

interface Props extends Pick<
  TextInputProps,
  'value' | 'onChangeText' | 'placeholder' | 'autoFocus' | 'onSubmitEditing' | 'returnKeyType'
> {
  label?: string;
  /** The password eye: the value is hidden until it is pressed. */
  secret?: boolean;
  /** False on the locked Vault, whose field is drawn without the eye. */
  eye?: boolean;
  /** A spinner at the right end, while what was typed is being checked. */
  busy?: boolean;
  mono?: boolean;
  /** Extra buttons beside the eye (the generator's dice). */
  actions?: { icon: IconName; label: string; onPress: () => void }[];
  keyboard?: 'default' | 'url';
  autoComplete?: 'current-password' | 'new-password' | 'off';
  /** Lines under the field: the hint and the errors. */
  children?: ReactNode;
}

const useStyles = makeStyles(({ c, ink }) => ({
  label: { marginBottom: space.s2 },
  box: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space.s4,
    borderRadius: radius.r2,
    backgroundColor: ink(0.04),
    borderWidth: 1,
    borderColor: c.line,
  },
  focus: { borderColor: c.lineHi, backgroundColor: ink(0.06) },
  input: { flex: 1, height: 52, padding: 0, color: c.text, fontSize: 14 },
  acts: { flexDirection: 'row', marginRight: -space.s3 },
  act: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
}));

/** A text field as drawn: 52 px, label above, hint and error lines below. */
export function Field({
  label,
  secret,
  eye = true,
  busy,
  mono,
  actions,
  keyboard = 'default',
  autoComplete,
  children,
  ...input
}: Props) {
  const s = useStyles();
  const [shown, setShown] = useState(false);
  const [focused, setFocused] = useState(false);
  const hidden = secret && !shown;
  return (
    <View>
      {label ? (
        <Txt size={12} weight={500} tone="dim" style={s.label}>
          {label}
        </Txt>
      ) : null}
      <View style={[s.box, focused && s.focus]}>
        <TextInput
          {...input}
          style={[s.input, { fontFamily: font(400, mono), fontSize: mono ? 13 : 14 }]}
          placeholderTextColor={s.theme.c.faint}
          {...caretProps(s.theme.c)}
          secureTextEntry={hidden}
          keyboardType={
            secret && shown ? 'visible-password' : keyboard === 'url' ? 'url' : 'default'
          }
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          autoComplete={autoComplete ?? (secret ? 'current-password' : 'off')}
          accessibilityLabel={label}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
        />
        {busy ? <ActivityIndicator size="small" color={s.theme.c.dim} /> : null}
        {(secret && eye) || actions ? (
          <View style={s.acts}>
            {actions?.map((a) => (
              <Pressable
                key={a.label}
                accessibilityRole="button"
                accessibilityLabel={a.label}
                style={s.act}
                onPress={a.onPress}
              >
                <Icon name={a.icon} />
              </Pressable>
            ))}
            {secret && eye ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={shown ? 'Hide' : 'Show'}
                style={s.act}
                onPress={() => setShown((v) => !v)}
              >
                <Icon name={shown ? 'eye-off' : 'eye'} />
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </View>
      {children}
    </View>
  );
}

/** The 12 px line under a field: dim, or the warn colour for an error. */
export function Hint({ children, error }: { children: ReactNode; error?: boolean }) {
  return (
    <Txt size={12} tone={error ? 'warn' : 'dim'} style={{ marginTop: space.s2 }} lh={1.4}>
      {children}
    </Txt>
  );
}
