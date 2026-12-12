import { Pressable, ScrollView, View } from 'react-native';
import type { NoteFilter } from '@cache/core';
import { radius, space } from '../../theme/theme';
import { makeStyles } from '../../theme/useStyles';
import { Txt } from '../../ui/Txt';
import { WorkspacePill } from '../workspaces/WorkspacePill';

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

/** The workspace button leads the row, then the tags in use; a tag chip filters, a second tap clears it. */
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
  return (
    <ScrollView
      horizontal
      accessibilityLabel="Workspace and tags"
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={s.row}
      // the pill's press area is 44 tall: the row grows by 8 and gives the 8 back as margin
      style={{
        marginHorizontal: -space.s4,
        marginTop: -space.s1,
        marginBottom: space.s4 - space.s1,
        flexGrow: 0,
      }}
    >
      <WorkspacePill />
      {tags.length > 0 ? <View style={s.sep} /> : null}
      {tags.map((tag) => {
        const pressed = filter.tag === tag;
        return (
          <Pressable
            key={tag}
            accessibilityRole="button"
            accessibilityState={{ selected: pressed }}
            hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
            style={[s.chip, pressed && s.on]}
            onPress={() => onFilter({ kind: 'all', tag: pressed ? null : tag })}
          >
            <Txt size={13} tone={pressed ? 'text' : 'dim'}>
              {`#${tag}`}
            </Txt>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
