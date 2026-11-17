import { Pressable, View } from 'react-native';
import { useInsets } from './insets';
import { radius, space } from '../theme/theme';
import { makeStyles } from '../theme/useStyles';
import { Icon, type IconName } from './Icon';
import { Txt } from './Txt';

export type Section = 'notes' | 'settings';

const ITEMS: { key: Section; icon: IconName; label: string }[] = [
  { key: 'notes', icon: 'note', label: 'Notes' },
  { key: 'settings', icon: 'settings', label: 'Settings' },
];

const useStyles = makeStyles(({ c, ink }) => ({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  dock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    padding: 4,
    borderRadius: radius.pill,
    // no backdrop blur without a native blur view: the glass is nearly opaque instead
    backgroundColor: c.glass.replace('rgb(', 'rgba(').replace(')', ',0.94)'),
    borderWidth: 1,
    borderColor: c.line,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s2,
    height: 44,
    paddingHorizontal: space.s4,
    borderRadius: radius.pill,
  },
  current: { backgroundColor: ink(0.09) },
}));

/** The floating glass pill. Search joins it with its unit. */
export function Dock({ current, onSelect }: { current: Section; onSelect: (s: Section) => void }) {
  const s = useStyles();
  const { c } = s.theme;
  const insets = useInsets();
  return (
    <View style={[s.wrap, { bottom: insets.bottom + space.s5 }]} pointerEvents="box-none">
      <View style={s.dock} accessibilityRole="tablist">
        {ITEMS.map(({ key, icon, label }) => {
          const on = key === current;
          return (
            <Pressable
              key={key}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              style={[s.item, on && s.current]}
              onPress={() => onSelect(key)}
            >
              <Icon name={icon} size={18} color={on ? c.text : c.dim} />
              <Txt size={13.5} weight={500} tone={on ? 'text' : 'dim'}>
                {label}
              </Txt>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
