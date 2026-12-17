import { Pressable, View } from 'react-native';
import type { ScopeChoice } from '@cache/core';
import { radius, space } from '../../theme/theme';
import { makeStyles } from '../../theme/useStyles';
import { Txt } from '../../ui/Txt';

const useStyles = makeStyles(({ c, ink }) => ({
  wrap: { paddingHorizontal: space.s3, paddingTop: space.s2, paddingBottom: 0 },
  // 44 tall so each button's press area is whole; the outline is drawn 36 tall inside it
  seg: { alignSelf: 'flex-start', flexDirection: 'row', height: 44, paddingHorizontal: 3 },
  outline: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: space.s1,
    bottom: space.s1,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: c.line,
  },
  hit: { height: 44, justifyContent: 'center' },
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
/** Inside a folder "This folder" comes first (board 48). */
const IN_FOLDER: [ScopeChoice, string][] = [['folder', 'This folder'], ...CHOICES];

/** "This workspace" or "All" under the search field, with "This folder" inside one (boards 14, 39, 48). */
export function ScopeSeg({
  choice,
  inFolder,
  onChoose,
}: {
  choice: ScopeChoice;
  inFolder: boolean;
  onChoose: (c: ScopeChoice) => void;
}) {
  const s = useStyles();
  return (
    <View style={s.wrap}>
      <View style={s.seg} accessibilityRole="radiogroup" accessibilityLabel="Search in">
        <View pointerEvents="none" style={s.outline} />
        {(inFolder ? IN_FOLDER : CHOICES).map(([value, label]) => (
          <Pressable
            key={value}
            accessibilityRole="radio"
            accessibilityState={{ checked: choice === value }}
            style={s.hit}
            onPress={() => onChoose(value)}
          >
            {/* never flattened: a flattened view that later gets its background loses the pill radius on Android */}
            <View collapsable={false} style={[s.btn, choice === value && s.on]}>
              <Txt size={13} tone={choice === value ? 'text' : 'dim'}>
                {label}
              </Txt>
            </View>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
