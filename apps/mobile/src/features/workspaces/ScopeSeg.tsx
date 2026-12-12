import { Pressable, View } from 'react-native';
import type { ScopeChoice } from '@cache/core';
import { radius, space } from '../../theme/theme';
import { makeStyles } from '../../theme/useStyles';
import { Txt } from '../../ui/Txt';

const useStyles = makeStyles(({ c, ink }) => ({
  wrap: { paddingHorizontal: space.s3, paddingTop: space.s3, paddingBottom: space.s1 },
  seg: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    padding: 3,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: c.line,
  },
  btn: {
    height: 30,
    paddingHorizontal: space.s3,
    borderRadius: radius.pill,
    justifyContent: 'center',
  },
  on: { backgroundColor: ink(0.09) },
}));

const CHOICES: [ScopeChoice, string][] = [
  ['this', 'This workspace'],
  ['all', 'All'],
];

/** "This workspace" or "All" under the search field (boards 14, 39). */
export function ScopeSeg({
  choice,
  onChoose,
}: {
  choice: ScopeChoice;
  onChoose: (c: ScopeChoice) => void;
}) {
  const s = useStyles();
  return (
    <View style={s.wrap}>
      <View style={s.seg} accessibilityRole="radiogroup" accessibilityLabel="Search in">
        {CHOICES.map(([value, label]) => (
          <Pressable
            key={value}
            accessibilityRole="radio"
            accessibilityState={{ checked: choice === value }}
            hitSlop={{ top: 7, bottom: 7 }}
            style={[s.btn, choice === value && s.on]}
            onPress={() => onChoose(value)}
          >
            <Txt size={13} tone={choice === value ? 'text' : 'dim'}>
              {label}
            </Txt>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
