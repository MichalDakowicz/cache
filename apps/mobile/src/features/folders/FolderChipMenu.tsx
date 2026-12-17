import { useRef } from 'react';
import { View } from 'react-native';
import { useStore } from '../../lib/store';
import { space } from '../../theme/theme';
import { makeStyles } from '../../theme/useStyles';
import { PickRow } from '../../ui/PickRow';
import { Popover } from '../../ui/Popover';
import { Txt } from '../../ui/Txt';
import { useNotes } from '../notes/useNotes';
import { folderSheets } from './folderSheets';
import { askDeleteFolder } from './folderWork';

const useStyles = makeStyles(({ c }) => ({
  head: { paddingHorizontal: space.s4, paddingTop: space.s2, paddingBottom: space.s1 },
  sep: { height: 1, marginVertical: space.s1, marginHorizontal: space.s4, backgroundColor: c.line },
}));

const close = () => folderSheets.set({ chip: null });

/** Board 45: the small menu a long press on a chip grows from the finger. */
export function FolderChipMenu() {
  const s = useStyles();
  const { chip } = useStore(folderSheets);
  const { folders } = useNotes();
  const held = folders.find((f) => f.id === chip?.id && f.deletedAt === null) ?? null;
  // the last chip's menu stays while it shrinks away
  const last = useRef(held);
  if (held) last.current = held;
  const shown = last.current;
  return (
    <Popover at={held ? (chip?.at ?? null) : null} onClose={close} label="Folder menu">
      {shown ? (
        <View>
          <Txt size={12} tone="faint" numberOfLines={1} style={s.head}>
            {shown.name || 'Folder'}
          </Txt>
          <PickRow
            lead="edit"
            height={44}
            label="Rename"
            onPress={() =>
              folderSheets.set({ chip: null, dialog: { kind: 'rename', id: shown.id } })
            }
          />
          <View style={s.sep} />
          <PickRow
            lead="trash"
            danger
            height={44}
            label="Delete…"
            onPress={() => {
              close();
              void askDeleteFolder(shown.id);
            }}
          />
        </View>
      ) : null}
    </Popover>
  );
}
