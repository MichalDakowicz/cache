import { Pressable, View } from 'react-native';
import { radius, space } from '../../theme/theme';
import { makeStyles } from '../../theme/useStyles';
import { Txt } from '../../ui/Txt';
import { memory } from '../workspaces/workspaceMemory';
import { folderSheets } from './folderSheets';
import { askDeleteFolder } from './folderWork';
import type { Chip } from './useFolderChips';

const useStyles = makeStyles(({ c, ink }) => ({
  // the press area is the full 44; the chip drawn inside it is 36
  hit: { height: 44, justifyContent: 'center' },
  chip: {
    height: 36,
    maxWidth: 180,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s2,
    paddingHorizontal: space.s3,
    borderRadius: radius.pill,
    backgroundColor: ink(0.05),
  },
  held: { backgroundColor: ink(0.09) },
  // an empty name stays empty: just the count in an outlined chip
  blank: { borderWidth: 1, borderColor: c.lineHi },
}));

const ACTIONS = [
  { name: 'rename', label: 'Rename' },
  { name: 'delete', label: 'Delete…' },
];

/** One folder of the open level: its name and a faint count; a tap opens it, a hold has its menu (boards 47, 52). */
export function FolderChip({ chip, held }: { chip: Chip; held: boolean }) {
  const s = useStyles();
  const { folder, count } = chip;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={folder.name || 'Folder'}
      accessibilityValue={{ text: String(count) }}
      accessibilityActions={ACTIONS}
      onAccessibilityAction={(e) =>
        e.nativeEvent.actionName === 'rename'
          ? folderSheets.set({ dialog: { kind: 'rename', id: folder.id } })
          : void askDeleteFolder(folder.id)
      }
      delayLongPress={350}
      style={s.hit}
      onPress={() => memory.rememberFolder(folder.id)}
      onLongPress={(e) =>
        folderSheets.set({
          chip: { id: folder.id, at: { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY } },
        })
      }
    >
      <View style={[s.chip, held && s.held, !folder.name && s.blank]}>
        {folder.name ? (
          <Txt size={13} tone={held ? 'text' : 'soft'} numberOfLines={1} style={{ flexShrink: 1 }}>
            {folder.name}
          </Txt>
        ) : null}
        <Txt size={12} tone="faint">
          {count}
        </Txt>
      </View>
    </Pressable>
  );
}
