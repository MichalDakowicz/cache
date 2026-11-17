import { Pressable, View } from 'react-native';
import { useStore } from '../../lib/store';
import { radius } from '../../theme/theme';
import { setThemePreference, themeStore, type ThemePreference } from '../../theme/preference';
import { makeStyles } from '../../theme/useStyles';
import { SetGroup, SetRow } from '../../ui/SetRow';
import { Txt } from '../../ui/Txt';

const OPTIONS: { value: ThemePreference; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

const useStyles = makeStyles(({ c, ink }) => ({
  seg: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: c.line,
  },
  item: { height: 30, paddingHorizontal: 12, borderRadius: radius.pill, justifyContent: 'center' },
  on: { backgroundColor: ink(0.09) },
}));

/** This phone's theme; each device keeps its own. */
export function AppearanceSection() {
  const s = useStyles();
  const { preference } = useStore(themeStore);
  return (
    <SetGroup title="Appearance">
      <SetRow title="Theme">
        <View style={s.seg} accessibilityRole="radiogroup">
          {OPTIONS.map(({ value, label }) => (
            <Pressable
              key={value}
              accessibilityRole="radio"
              accessibilityState={{ checked: preference === value }}
              // 30 px drawn, 44 px to touch
              hitSlop={{ top: 7, bottom: 7 }}
              style={[s.item, preference === value && s.on]}
              onPress={() => setThemePreference(value)}
            >
              <Txt size={13} tone={preference === value ? 'text' : 'dim'}>
                {label}
              </Txt>
            </Pressable>
          ))}
        </View>
      </SetRow>
    </SetGroup>
  );
}
