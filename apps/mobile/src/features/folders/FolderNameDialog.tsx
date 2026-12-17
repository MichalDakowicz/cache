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
import { createFolderAndMove } from './createAndMove';
import { folderSheets, type FolderDialog } from './folderSheets';
import { createFolder, renameFolder } from './folderWork';

type Naming = Exclude<FolderDialog, { kind: 'delete' }>;

const close = () => folderSheets.set({ dialog: null });

function Form({
  dialog,
  initial,
  item,
}: {
  dialog: Naming;
  initial: string;
  item: Parameters<typeof createFolderAndMove>[4] | undefined;
}) {
  const [name, setName] = useState(initial);
  // the button and the keyboard's Done can both fire: only the first counts
  const once = useRef(createSubmitOnce()).current;
  const renaming = dialog.kind === 'rename';
  // the empty name is allowed and stays empty: nothing here refuses it
  const submit = () => {
    if (!once()) return;
    close();
    if (dialog.kind === 'rename') return void renameFolder(dialog.id, name);
    if (!dialog.move) return void createFolder(dialog.workspace, dialog.parent, name);
    if (item)
      void createFolderAndMove(dialog.workspace, dialog.parent, name, dialog.move.table, item);
  };
  return (
    <View>
      <Txt size={20} weight={600} heading style={{ marginBottom: space.s4 }}>
        {renaming ? 'Rename folder' : 'New folder'}
      </Txt>
      <Field
        label="Name"
        placeholder="Maths"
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

/** Board 51: the New folder / Rename folder card. */
export function FolderNameDialog() {
  const { dialog } = useStore(folderSheets);
  const { folders, all: notes } = useNotes();
  const docs = useDocs('notes').all;
  const naming = dialog && dialog.kind !== 'delete' ? dialog : null;
  const live = (id: string | null) =>
    id === null || folders.some((f) => f.id === id && f.deletedAt === null);
  const target = naming?.kind === 'rename' ? folders.find((f) => f.id === naming.id) : undefined;
  const move = naming?.kind === 'new' ? naming.move : undefined;
  const item = move
    ? move.table === 'docs'
      ? docs.find((d) => d.id === move.id)
      : notes.find((n) => n.id === move.id)
    : undefined;
  // deleted on another device (the folder, or the one it goes in), or the item trashed or gone: nothing left to do
  const gone =
    (naming?.kind === 'rename' && (!target || target.deletedAt !== null)) ||
    (naming?.kind === 'new' && !live(naming.parent)) ||
    (!!move && (!item || !!item.trashedAt));
  useEffect(() => {
    if (gone) close();
  }, [gone]);
  // what was shown stays while the card fades out
  const last = useRef<{ dialog: Naming; initial: string; item: typeof item } | null>(null);
  if (naming && !gone) last.current = { dialog: naming, initial: target?.name ?? '', item };
  const shown = last.current;
  return (
    <CardDialog
      visible={!!naming && !gone}
      onClose={close}
      label={shown?.dialog.kind === 'rename' ? 'Rename folder' : 'New folder'}
    >
      {shown ? (
        <Form
          key={JSON.stringify(shown.dialog)}
          dialog={shown.dialog}
          initial={shown.initial}
          item={shown.item}
        />
      ) : null}
    </CardDialog>
  );
}
