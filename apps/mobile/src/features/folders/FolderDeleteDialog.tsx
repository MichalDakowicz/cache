import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import {
  folderDeleteSub,
  folderDeleteTitle,
  moveUpLabel,
  type DeleteContents,
  type DeletePlan,
  type Folder,
} from '@cache/core';
import { createSubmitOnce } from '../../lib/submitOnce';
import { useStore } from '../../lib/store';
import { space } from '../../theme/theme';
import { CardDialog } from '../../ui/CardDialog';
import { PickRow } from '../../ui/PickRow';
import { Pill } from '../../ui/Pill';
import { Txt } from '../../ui/Txt';
import { useNotes } from '../notes/useNotes';
import { folderSheets } from './folderSheets';
import { deleteFolder } from './folderWork';

const close = () => folderSheets.set({ dialog: null });

function Form({ target, plan, up }: { target: Folder; plan: DeletePlan; up: string }) {
  // the first choice is marked, so a tap on Delete folder is never destructive by accident
  const [contents, setContents] = useState<DeleteContents>('move');
  const once = useRef(createSubmitOnce()).current;
  return (
    <View>
      <Txt size={20} weight={600} heading style={{ marginBottom: space.s2 }}>
        {folderDeleteTitle(target.name)}
      </Txt>
      <Txt size={13} tone="dim" lh={1.45} style={{ marginBottom: space.s3 }}>
        {folderDeleteSub(plan.items, plan.folders)}
      </Txt>
      <View accessibilityRole="radiogroup" accessibilityLabel="Its notes and docs">
        <PickRow
          lead="radio"
          checked={contents === 'move'}
          label={moveUpLabel(up)}
          onPress={() => setContents('move')}
        />
        <PickRow
          lead="radio"
          checked={contents === 'trash'}
          label="Delete them too"
          count="30 days in the trash"
          onPress={() => setContents('trash')}
        />
      </View>
      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'flex-end',
          gap: space.s2,
          marginTop: space.s4,
        }}
      >
        <Pill variant="ghost" label="Cancel" onPress={close} />
        <Pill
          variant="primary"
          label="Delete folder"
          onPress={() => {
            if (!once()) return;
            close();
            void deleteFolder(target.id, contents, plan.items);
          }}
        />
      </View>
    </View>
  );
}

/** Board 53: asked every time a folder with anything in it is deleted. */
export function FolderDeleteDialog() {
  const { dialog } = useStore(folderSheets);
  const { folders, workspaces } = useNotes();
  const asking = dialog?.kind === 'delete' ? dialog : null;
  const target = asking ? folders.find((f) => f.id === asking.id) : undefined;
  // deleted on another device while the card was open: nothing left to ask
  const gone = !!asking && (!target || target.deletedAt !== null);
  useEffect(() => {
    if (gone) close();
  }, [gone]);
  const up =
    folders.find((f) => f.id === target?.parentId)?.name ??
    workspaces.live.find((w) => w.id === target?.workspaceId)?.name ??
    '';
  const last = useRef<{ target: Folder; plan: DeletePlan; up: string } | null>(null);
  if (asking && target && !gone) last.current = { target, plan: asking.plan, up };
  const shown = last.current;
  return (
    <CardDialog visible={!!asking && !gone} onClose={close} label="Delete folder">
      {shown ? <Form key={shown.target.id} {...shown} /> : null}
    </CardDialog>
  );
}
