import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { radius, space } from '../theme/theme';
import { makeStyles } from '../theme/useStyles';
import { Icon } from './Icon';
import { Txt } from './Txt';

const useStyles = makeStyles(({ c }) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s4,
    minHeight: 64,
    paddingVertical: space.s2,
    borderBottomWidth: 1,
    borderBottomColor: c.line,
  },
  grow: { flex: 1, minWidth: 0 },
  val: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s1,
    height: 44,
    paddingLeft: space.s4,
    paddingRight: space.s3,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: c.lineHi,
  },
  group: { marginBottom: space.s6 },
}));

/** A settings row: title and hint on the left, the control on the right. */
export function SetRow({
  title,
  hint,
  children,
}: {
  title: ReactNode;
  hint?: string | undefined;
  children?: ReactNode;
}) {
  const s = useStyles();
  return (
    <View style={s.row}>
      <View style={s.grow}>
        {typeof title === 'string' ? <Txt size={14}>{title}</Txt> : title}
        {hint ? (
          <Txt size={12.5} tone="dim" lh={1.45} style={{ marginTop: 2 }}>
            {hint}
          </Txt>
        ) : null}
      </View>
      {children}
    </View>
  );
}

/** A section: its 15 px heading, then the rows. */
export function SetGroup({
  title,
  lede,
  children,
}: {
  title: string;
  lede?: string;
  children: ReactNode;
}) {
  const s = useStyles();
  return (
    <View style={s.group}>
      <Txt size={15} weight={600} heading style={{ marginBottom: space.s2 }}>
        {title}
      </Txt>
      {lede ? (
        <Txt size={12.5} tone="dim" lh={1.5} style={{ marginBottom: space.s2 }}>
          {lede}
        </Txt>
      ) : null}
      {children}
    </View>
  );
}

/** The value of a picker row: the current choice and a chevron; a tap opens the bottom sheet. */
export function ValueButton({
  label,
  value,
  onPress,
}: {
  label: string;
  value: string;
  onPress: () => void;
}) {
  const s = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value}`}
      style={({ pressed }) => [s.val, { transform: [{ scale: pressed ? 0.97 : 1 }] }]}
      onPress={onPress}
    >
      <Txt size={13}>{value}</Txt>
      <View style={{ transform: [{ rotate: '90deg' }] }}>
        <Icon name="chevron" size={14} />
      </View>
    </Pressable>
  );
}
