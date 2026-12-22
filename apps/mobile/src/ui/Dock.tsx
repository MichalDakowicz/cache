import { Pressable, useWindowDimensions, View } from 'react-native';
import { useInsets } from './insets';
import { radius, space } from '../theme/theme';
import { makeStyles } from '../theme/useStyles';
import { Icon, type IconName } from './Icon';
import { useKeyboardUp } from './useKeyboardUp';

export type Section = 'notes' | 'vault' | 'envs' | 'search' | 'settings';

const ITEMS: { key: Section; icon: IconName; label: string }[] = [
  { key: 'notes', icon: 'note', label: 'Notes' },
  { key: 'vault', icon: 'key', label: 'Vault' },
  { key: 'envs', icon: 'env', label: 'Envs' },
  { key: 'search', icon: 'search', label: 'Search' },
  { key: 'settings', icon: 'settings', label: 'Settings' },
];

/** The items are drawn 52 high; with this their tap area is the pill's whole 62. */
const REACH = { top: 5, bottom: 5 };

/** Shares of the screen width, capped. Six buttons (with Ask) must still fit a 360 screen. */
const itemWidth = (screen: number) => Math.round(Math.min(screen * 0.155, 68));
const iconSize = (screen: number) => Math.round(Math.min(screen * 0.084, 36));

const useStyles = makeStyles(({ c, ink }) => ({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  dock: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: radius.pill,
    // no backdrop blur without a native blur view: the glass is nearly opaque instead
    backgroundColor: c.glass.replace('rgb(', 'rgba(').replace(')', ',0.94)'),
    borderWidth: 1,
    borderColor: c.line,
  },
  item: {
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
  },
  current: { backgroundColor: ink(0.09) },
}));

/** The floating glass pill of board 58: icons only. It steps aside while the keyboard is up. */
export function Dock({ current, onSelect }: { current: Section; onSelect: (s: Section) => void }) {
  const s = useStyles();
  const { c } = s.theme;
  const insets = useInsets();
  const { width } = useWindowDimensions();
  const keyboard = useKeyboardUp();
  if (keyboard) return null;
  return (
    <View style={[s.wrap, { bottom: insets.bottom + space.s5 }]} pointerEvents="box-none">
      <View style={s.dock} accessibilityRole="tablist">
        {ITEMS.map(({ key, icon, label }) => {
          const on = key === current;
          return (
            <Pressable
              key={key}
              accessibilityRole="tab"
              accessibilityLabel={label}
              accessibilityState={{ selected: on }}
              hitSlop={REACH}
              style={[s.item, { width: itemWidth(width) }, on && s.current]}
              onPress={() => onSelect(key)}
            >
              <Icon name={icon} size={iconSize(width)} color={on ? c.text : c.dim} />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
