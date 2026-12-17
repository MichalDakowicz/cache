import { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { flatten } from '../../lib/color';
import { useStore } from '../../lib/store';
import { space } from '../../theme/theme';
import { makeStyles } from '../../theme/useStyles';
import { Fade } from '../../ui/Fade';
import { useCurrentWorkspace } from '../workspaces/useCurrentWorkspace';
import { FolderChip } from './FolderChip';
import { folderSheets } from './folderSheets';
import { useFolderChips } from './useFolderChips';

const useStyles = makeStyles(() => ({
  row: { gap: space.s1, paddingHorizontal: space.s4 },
}));

const FADE = 40;

/**
 * The subfolders of the level, a row under the pill that scrolls sideways and fades at its end
 * (board 40). It is not there while the level has none.
 */
export function FolderChips() {
  const s = useStyles();
  const { c } = s.theme;
  const chips = useFolderChips();
  const level = useCurrentWorkspace().folder ?? 'top';
  const held = useStore(folderSheets).chip?.id;
  const [box, setBox] = useState({ view: 0, content: 0, x: 0 });
  // a new level starts at its left end, not where the last one was scrolled to
  useEffect(() => setBox((b) => ({ ...b, x: 0 })), [level]);
  if (chips.length === 0) return null;
  // the end fades only while there is more to scroll to
  const more = box.content - box.view - box.x > 1;
  return (
    <View
      style={{
        marginHorizontal: -space.s4,
        // the chips' press area is 44 tall, the chip 36: the 8 is given back as margin
        marginTop: -space.s1,
        marginBottom: space.s4 - space.s1,
      }}
    >
      <ScrollView
        key={level}
        horizontal
        accessibilityRole="toolbar"
        accessibilityLabel="Folders"
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={s.row}
        scrollEventThrottle={32}
        onLayout={(e) => setBox((b) => ({ ...b, view: e.nativeEvent.layout.width }))}
        onContentSizeChange={(w) => setBox((b) => ({ ...b, content: w }))}
        onScroll={(e) => setBox((b) => ({ ...b, x: e.nativeEvent.contentOffset.x }))}
      >
        {chips.map((chip) => (
          <FolderChip key={chip.folder.id} chip={chip} held={held === chip.folder.id} />
        ))}
      </ScrollView>
      {more ? (
        <View pointerEvents="none" style={{ position: 'absolute', top: 0, right: 0 }}>
          <Fade
            width={FADE}
            height={44}
            color={flatten(c.bg, c.bg)?.join(',') ?? '0,0,0'}
            direction="down"
          />
        </View>
      ) : null}
    </View>
  );
}
