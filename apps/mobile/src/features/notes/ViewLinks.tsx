import { Pressable, View } from 'react-native';
import { space } from '../../theme/theme';
import { makeStyles } from '../../theme/useStyles';
import { Txt } from '../../ui/Txt';
import type { Section } from './sectionRules';

const useStyles = makeStyles(({ c }) => ({
  rule: { height: 1, marginTop: space.s6, marginBottom: space.s2, backgroundColor: c.line },
  links: { flexDirection: 'row', justifyContent: 'space-between' },
  link: { height: 44, justifyContent: 'center', paddingHorizontal: space.s1 },
}));

/** Archive on the left, Trash on the right, below a hairline; the pressed one opens under them. */
export function ViewLinks({
  section,
  onToggle,
  onLayout,
}: {
  section: Section | null;
  onToggle: (section: Section) => void;
  onLayout: (y: number) => void;
}) {
  const s = useStyles();
  const link = (target: Section, label: string) => (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ expanded: section === target }}
      style={s.link}
      onPress={() => onToggle(target)}
    >
      <Txt size={13} tone={section === target ? 'text' : 'faint'}>
        {label}
      </Txt>
    </Pressable>
  );
  return (
    <View onLayout={(e) => onLayout(e.nativeEvent.layout.y)}>
      <View style={s.rule} />
      <View style={s.links} accessibilityLabel="Archive and trash">
        {link('archive', 'Archive')}
        {link('trash', 'Trash')}
      </View>
    </View>
  );
}
