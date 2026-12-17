import { Pressable, View, type GestureResponderEvent } from 'react-native';
import { radius, space } from '../theme/theme';
import { makeStyles } from '../theme/useStyles';
import { Icon, type IconName } from './Icon';
import { Txt } from './Txt';

// deeper folders stop indenting, so a long name keeps its room (the web caps at 5 too)
const MAX_DEPTH = 5;

const useStyles = makeStyles(({ c, ink }) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s3,
    paddingHorizontal: space.s4,
    borderRadius: radius.r2,
  },
  radio: { width: 14, height: 14, borderRadius: 7, borderWidth: 1.5, borderColor: c.faint },
  on: { borderWidth: 4, borderColor: c.text },
  held: { backgroundColor: ink(0.08) },
  off: { opacity: 0.5 },
}));

interface Props {
  /** Blank is allowed: an empty name stays empty. */
  label: string;
  /** What TalkBack says when the label is blank. */
  fallback?: string;
  /** The faint text at the right: a count, or "30 days in the trash". */
  count?: number | string | undefined;
  /** A radio (with `checked`), or the icon of a menu row. */
  lead: 'radio' | IconName;
  checked?: boolean;
  /** Its long-press menu is open: the row stays lit. */
  held?: boolean;
  disabled?: boolean;
  /** The destructive row: warn colour. */
  danger?: boolean;
  /** Levels in a tree, 16 px each. */
  depth?: number;
  /** 48 in a sheet, 44 in a popover. */
  height?: number;
  onPress: () => void;
  onLongPress?: (e: GestureResponderEvent) => void;
  /** TalkBack cannot long-press: these are its custom actions. */
  actions?: { name: string; label: string }[];
  onAction?: (name: string) => void;
}

/** One row of a list in a sheet or card: radio or icon, the name, a faint count (boards 32, 37, 38). */
export function PickRow({
  label,
  fallback = '',
  count,
  lead,
  checked,
  held,
  disabled,
  danger,
  depth = 0,
  height = 48,
  onPress,
  onLongPress,
  actions,
  onAction,
}: Props) {
  const s = useStyles();
  const { c } = s.theme;
  return (
    <Pressable
      accessibilityRole={lead === 'radio' ? 'radio' : 'menuitem'}
      accessibilityLabel={label || fallback}
      accessibilityState={{
        disabled: !!disabled,
        ...(lead === 'radio' ? { checked: !!checked } : {}),
      }}
      disabled={disabled}
      accessibilityValue={count === undefined ? {} : { text: String(count) }}
      {...(actions ? { accessibilityActions: actions } : {})}
      onAccessibilityAction={(e) => onAction?.(e.nativeEvent.actionName)}
      delayLongPress={350}
      style={({ pressed }) => [
        s.row,
        { height },
        (held || pressed) && s.held,
        disabled && s.off,
        depth > 0 && { paddingLeft: space.s4 * (Math.min(depth, MAX_DEPTH) + 1) },
      ]}
      onPress={onPress}
      {...(onLongPress ? { onLongPress } : {})}
    >
      {lead === 'radio' ? (
        <View style={[s.radio, checked && s.on]} />
      ) : (
        <Icon name={lead} color={danger ? c.warn : c.dim} />
      )}
      <Txt
        size={14}
        tone={danger ? 'warn' : checked ? 'text' : 'soft'}
        numberOfLines={1}
        style={{ flex: 1 }}
      >
        {label}
      </Txt>
      {count !== undefined ? (
        <Txt size={12} tone="faint">
          {count}
        </Txt>
      ) : null}
    </Pressable>
  );
}
