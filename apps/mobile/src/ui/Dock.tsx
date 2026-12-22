import { Pressable, useWindowDimensions, View } from 'react-native';
import { useInsets } from './insets';
import { radius, space } from '../theme/theme';
import { makeStyles } from '../theme/useStyles';
import { dockFit, NAME_SIZE } from '../lib/dockFit';
import { Icon, type IconName } from './Icon';
import { Txt } from './Txt';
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
    gap: 2,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
  },
  current: { backgroundColor: ink(0.09) },
}));

/** The floating glass pill of board 58: names while they fit. It steps aside for the keyboard. */
export function Dock({ current, onSelect }: { current: Section; onSelect: (s: Section) => void }) {
  const s = useStyles();
  const { c } = s.theme;
  const insets = useInsets();
  const screen = useWindowDimensions();
  const { width, names } = dockFit(screen.width, screen.fontScale);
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
              style={[s.item, { width }, on && s.current]}
              onPress={() => onSelect(key)}
            >
              <Icon name={icon} size={names ? 24 : 26} color={on ? c.text : c.dim} />
              {names ? (
                <Txt size={NAME_SIZE} weight={500} tone={on ? 'text' : 'dim'} numberOfLines={1}>
                  {label}
                </Txt>
              ) : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
