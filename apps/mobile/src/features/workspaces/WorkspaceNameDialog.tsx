import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { createSubmitOnce } from '../../lib/submitOnce';
import { useStore } from '../../lib/store';
import { space } from '../../theme/theme';
import { CardDialog } from '../../ui/CardDialog';
import { Field } from '../../ui/Field';
import { Pill } from '../../ui/Pill';
import { Txt } from '../../ui/Txt';
import { useDocs } from '../docs/useDocs';
import { useNotes } from '../notes/useNotes';
import { createAndMove, createWorkspace, renameWorkspace } from './workspaceActions';
import { workspaceSheets, type WorkspaceDialog } from './workspaceSheets';

type Naming = Extract<WorkspaceDialog, { kind: 'new' | 'rename' }>;

const close = () => workspaceSheets.set({ dialog: null });

function Form({ dialog, initial }: { dialog: Naming; initial: string }) {
  const [name, setName] = useState(initial);
  const notes = useNotes().all;
  const docs = useDocs('notes').all;
  // the button and the keyboard's Done can both fire: only the first counts
  const once = useRef(createSubmitOnce()).current;
  const renaming = dialog.kind === 'rename';
  // the empty name is allowed and stays empty: nothing here refuses it
  const submit = () => {
    if (!once()) return;
    close();
    if (dialog.kind === 'rename') return void renameWorkspace(dialog.id, name);
    if (!dialog.move) return void createWorkspace(name);
    // an item that vanished meanwhile makes nothing: this is not a plain create
    const item =
      dialog.move.table === 'docs'
        ? docs.find((d) => d.id === dialog.move!.id)
        : notes.find((n) => n.id === dialog.move!.id);
    if (item && !item.trashedAt) void createAndMove(name, dialog.move.table, item);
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
  const { workspaces, all: notes } = useNotes();
  const docs = useDocs('notes').all;
  const naming = dialog && dialog.kind !== 'delete' ? dialog : null;
  const target =
    naming?.kind === 'rename' ? workspaces.live.find((w) => w.id === naming.id) : undefined;
  // renaming one that was deleted on another device, or moving an item that was trashed or went: nothing left to do
  const move = naming?.kind === 'new' ? naming.move : undefined;
  const item = move
    ? move.table === 'docs'
      ? docs.find((d) => d.id === move.id)
      : notes.find((n) => n.id === move.id)
    : null;
  const gone = (naming?.kind === 'rename' && !target) || (!!move && (!item || !!item.trashedAt));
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
