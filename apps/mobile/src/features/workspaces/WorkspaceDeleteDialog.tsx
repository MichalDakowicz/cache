import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { deleteSub, deleteTitle, type DeleteContents, type Workspace } from '@cache/core';
import { createSubmitOnce } from '../../lib/submitOnce';
import { useStore } from '../../lib/store';
import { space } from '../../theme/theme';
import { CardDialog } from '../../ui/CardDialog';
import { PickRow } from '../../ui/PickRow';
import { Pill } from '../../ui/Pill';
import { Txt } from '../../ui/Txt';
import { useNotes } from '../notes/useNotes';
import { confirmDeleteWorkspace } from './workspaceActions';
import { workspaceSheets } from './workspaceSheets';

const close = () => workspaceSheets.set({ dialog: null });

function Form({ target, count, mainName }: { target: Workspace; count: number; mainName: string }) {
  // the first choice is marked, so a tap on Delete workspace is never destructive by accident
  const [contents, setContents] = useState<DeleteContents>('move');
  const once = useRef(createSubmitOnce()).current;
  return (
    <View>
      <Txt size={20} weight={600} heading style={{ marginBottom: space.s2 }}>
        {deleteTitle(target.name)}
      </Txt>
      <Txt size={13} tone="dim" lh={1.45} style={{ marginBottom: space.s3 }}>
        {deleteSub(count)}
      </Txt>
      <View accessibilityRole="radiogroup" accessibilityLabel="Its notes and docs">
        <PickRow
          lead="radio"
          checked={contents === 'move'}
          label={`Move them to ${mainName}`}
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
          label="Delete workspace"
          onPress={() => {
            if (!once()) return;
            close();
            void confirmDeleteWorkspace(target.id, contents, count);
          }}
        />
      </View>
    </View>
  );
}

/** Board 37: asked every time a workspace with notes or docs in it is deleted. */
export function WorkspaceDeleteDialog() {
  const { dialog } = useStore(workspaceSheets);
  const { workspaces } = useNotes();
  const asking = dialog?.kind === 'delete' ? dialog : null;
  const target = asking ? workspaces.live.find((w) => w.id === asking.id) : undefined;
  const mainName = workspaces.live.find((w) => w.isMain)?.name ?? '';
  // deleted on another device while the card was open: nothing left to ask
  const gone = !!asking && !target;
  useEffect(() => {
    if (gone) close();
  }, [gone]);
  const last = useRef<{ target: Workspace; count: number } | null>(null);
  if (asking && target) last.current = { target, count: asking.count };
  const shown = last.current;
  return (
    <CardDialog visible={!!asking && !gone} onClose={close} label="Delete workspace">
      {shown ? (
        <Form key={`${shown.target.id}:${shown.count}`} {...shown} mainName={mainName} />
      ) : null}
    </CardDialog>
  );
}
