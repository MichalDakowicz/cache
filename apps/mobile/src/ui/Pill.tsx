import { ActivityIndicator, Pressable, View, type ViewStyle } from 'react-native';
import { radius, space } from '../theme/theme';
import { makeStyles } from '../theme/useStyles';
import { Icon, type IconName } from './Icon';
import { Txt } from './Txt';

interface Props {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'outline' | 'ghost';
  /** `lg` is the 52 px button of the connect and lock screens. */
  size?: 'md' | 'lg';
  icon?: IconName;
  /** Warn-coloured label, as Disconnect is drawn. */
  warn?: boolean;
  busy?: boolean;
  disabled?: boolean;
  block?: boolean;
  style?: ViewStyle;
}

const useStyles = makeStyles(({ c }) => ({
  base: {
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.s2,
    paddingHorizontal: space.s4,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: c.lineHi,
  },
  lg: { height: 52, paddingHorizontal: space.s5 },
  primary: { backgroundColor: c.primary, borderColor: c.primary },
  ghost: { borderColor: 'transparent' },
  block: { alignSelf: 'stretch' },
  off: { opacity: 0.5 },
}));

export function Pill({
  label,
  onPress,
  variant = 'outline',
  size = 'md',
  icon,
  warn,
  busy,
  disabled,
  block,
  style,
}: Props) {
  const s = useStyles();
  const { c } = s.theme;
  const tone =
    variant === 'primary' ? 'onPrimary' : warn ? 'warn' : variant === 'ghost' ? 'dim' : 'text';
  const color = c[tone];
  const off = disabled || busy;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!busy }}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => [
        s.base,
        size === 'lg' && s.lg,
        variant === 'primary' && s.primary,
        variant === 'ghost' && s.ghost,
        block && s.block,
        disabled && s.off,
        { transform: [{ scale: pressed ? 0.97 : 1 }] },
        style,
      ]}
    >
      {busy ? (
        <ActivityIndicator size="small" color={color} />
      ) : icon ? (
        <View>
          <Icon name={icon} size={16} color={color} />
        </View>
      ) : null}
      <Txt size={size === 'lg' ? 14 : 13.5} weight={variant === 'primary' ? 600 : 500} tone={tone}>
        {label}
      </Txt>
    </Pressable>
  );
}
