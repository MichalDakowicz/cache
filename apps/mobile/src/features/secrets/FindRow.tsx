import { TextInput, View } from 'react-native';
import { caretProps } from '../../theme/caretProps';
import { font } from '../../theme/fonts';
import { radius, space } from '../../theme/theme';
import { makeStyles } from '../../theme/useStyles';
import { noteTouch } from '../lock/activity';
import { LockPill } from './LockPill';

const useStyles = makeStyles(({ c, ink }) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s2,
    marginTop: space.s1,
    marginBottom: space.s3,
  },
  input: {
    flex: 1,
    height: 48,
    paddingHorizontal: space.s4,
    paddingVertical: 0,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: c.line,
    backgroundColor: ink(0.04),
    color: c.text,
    fontSize: 14,
    fontFamily: font(400),
  },
}));

/** The search field over a list of secrets, with the lock pill beside it. */
export function FindRow({
  placeholder,
  value,
  onChange,
}: {
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const s = useStyles();
  return (
    <View style={s.row}>
      <TextInput
        style={s.input}
        placeholder={placeholder}
        placeholderTextColor={s.theme.c.faint}
        accessibilityLabel={placeholder}
        value={value}
        onChangeText={(text) => {
          noteTouch();
          onChange(text);
        }}
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
        {...caretProps(s.theme.c)}
      />
      <LockPill />
    </View>
  );
}
