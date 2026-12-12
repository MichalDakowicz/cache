import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { useStore } from '../../lib/store';
import { space } from '../../theme/theme';
import { CardDialog } from '../../ui/CardDialog';
import { Field } from '../../ui/Field';
import { Pill } from '../../ui/Pill';
import { Txt } from '../../ui/Txt';
import { useNotes } from '../notes/useNotes';
import { createAndMove, createWorkspace, renameWorkspace } from './workspaceActions';
import { workspaceSheets, type WorkspaceDialog } from './workspaceSheets';

type Naming = Extract<WorkspaceDialog, { kind: 'new' | 'rename' }>;

const close = () => workspaceSheets.set({ dialog: null });

function Form({ dialog, initial }: { dialog: Naming; initial: string }) {
  const [name, setName] = useState(initial);
  const { all } = useNotes();
  const renaming = dialog.kind === 'rename';
  // the empty name is allowed and stays empty: nothing here refuses it
  const submit = () => {
    close();
    if (dialog.kind === 'rename') return void renameWorkspace(dialog.id, name);
    const note = dialog.moveId ? all.find((n) => n.id === dialog.moveId) : undefined;
    void (note ? createAndMove(name, note) : createWorkspace(name));
  };
  return (
    <View>
      <Txt size={20} weight={600} heading style={{ marginBottom: space.s4 }}>
        {renaming ? 'Rename workspace' : 'New workspace'}
      </Txt>
      <Field
        label="Name"
        placeholder="Matro release"
        value={name}
        onChangeText={setName}
        onSubmitEditing={submit}
        returnKeyType="done"
        autoFocus
      />
      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'flex-end',
          gap: space.s2,
          marginTop: space.s4,
        }}
      >
        <Pill variant="ghost" label="Cancel" onPress={close} />
        <Pill variant="primary" label={renaming ? 'Rename' : 'Create'} onPress={submit} />
      </View>
    </View>
  );
}

/** Board 33: the New / Rename card. */
export function WorkspaceNameDialog() {
  const { dialog } = useStore(workspaceSheets);
  const { workspaces } = useNotes();
  const naming = dialog && dialog.kind !== 'delete' ? dialog : null;
  const target =
    naming?.kind === 'rename' ? workspaces.live.find((w) => w.id === naming.id) : undefined;
  // renaming one that was deleted on another device: nothing left to rename
  const gone = naming?.kind === 'rename' && !target;
  useEffect(() => {
    if (gone) close();
  }, [gone]);
  // what was shown stays while the card fades out
  const last = useRef<{ dialog: Naming; initial: string } | null>(null);
  if (naming && !gone) last.current = { dialog: naming, initial: target?.name ?? '' };
  const shown = last.current;
  return (
    <CardDialog
      visible={!!naming && !gone}
      onClose={close}
      label={shown?.dialog.kind === 'rename' ? 'Rename workspace' : 'New workspace'}
    >
      {shown ? (
        <Form key={JSON.stringify(shown.dialog)} dialog={shown.dialog} initial={shown.initial} />
      ) : null}
    </CardDialog>
  );
}
