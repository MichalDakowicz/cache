import { Pressable, ScrollView, View } from 'react-native';
import type { KindFilter, NoteFilter } from '@cache/core';
import { radius, space } from '../../theme/theme';
import { makeStyles } from '../../theme/useStyles';
import { Txt } from '../../ui/Txt';

const KINDS: [KindFilter, string][] = [
  ['all', 'All'],
  ['lists', 'Lists'],
  ['links', 'Links'],
  ['week', 'This week'],
];

const useStyles = makeStyles(({ c, ink }) => ({
  row: { alignItems: 'center', gap: space.s1, paddingHorizontal: space.s4 },
  chip: {
    height: 36,
    paddingHorizontal: space.s3,
    borderRadius: radius.pill,
    justifyContent: 'center',
  },
  on: { backgroundColor: ink(0.09) },
  sep: { width: 1, height: 16, marginHorizontal: space.s2, backgroundColor: c.line },
}));

/** All, Lists, Links, This week, then the tags in use; a tag chip filters, a second tap clears it. */
export function Filters({
  filter,
  tags,
  onFilter,
}: {
  filter: NoteFilter;
  tags: string[];
  onFilter: (filter: NoteFilter) => void;
}) {
  const s = useStyles();
  const chip = (label: string, pressed: boolean, onPress: () => void) => (
    <Pressable
      key={label}
      accessibilityRole="button"
      accessibilityState={{ selected: pressed }}
      hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
      style={[s.chip, pressed && s.on]}
      onPress={onPress}
    >
      <Txt size={13} tone={pressed ? 'text' : 'dim'}>
        {label}
      </Txt>
    </Pressable>
  );
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={s.row}
      style={{ marginHorizontal: -space.s4, marginBottom: space.s4, flexGrow: 0 }}
    >
      {KINDS.map(([kind, label]) =>
        chip(label, filter.kind === kind && !filter.tag, () => onFilter({ kind, tag: null })),
      )}
      {tags.length > 0 ? <View style={s.sep} /> : null}
      {tags.map((tag) =>
        chip(`#${tag}`, filter.tag === tag, () =>
          onFilter({ kind: 'all', tag: filter.tag === tag ? null : tag }),
        ),
      )}
    </ScrollView>
  );
}
