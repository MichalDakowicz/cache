import { useRef } from 'react';
import { View } from 'react-native';
import { menuHead, moveHead, moveTargets, workspaceOf, type Note } from '@cache/core';
import { useStore } from '../../lib/store';
import { space } from '../../theme/theme';
import { makeStyles } from '../../theme/useStyles';
import { PickRow } from '../../ui/PickRow';
import { Sheet } from '../../ui/Sheet';
import { Txt } from '../../ui/Txt';
import { useNotes } from '../notes/useNotes';
import { useWorkspaceCounts } from './useWorkspaceCounts';
import { moveNote } from './workspaceActions';
import { workspaceSheets } from './workspaceSheets';

const useStyles = makeStyles(({ c }) => ({
  head: { paddingHorizontal: space.s4, paddingTop: space.s2, paddingBottom: space.s1 },
  sep: { height: 1, marginVertical: space.s1, marginHorizontal: space.s4, backgroundColor: c.line },
}));

const close = () => workspaceSheets.set({ move: null });

function Rows({ note }: { note: Note }) {
  const s = useStyles();
  const { workspaces } = useNotes();
  const counts = useWorkspaceCounts();
  const here = workspaceOf({ workspace_id: note.workspaceId }, workspaces.all);
  return (
    <View accessibilityRole="menu">
      <Txt size={12} tone="faint" numberOfLines={1} style={s.head}>
        {moveHead(menuHead(note))}
      </Txt>
      {moveTargets(workspaces.live, here).map((w) => (
        <PickRow
          key={w.id}
          lead="workspace"
          label={w.name}
          fallback="Workspace"
          count={counts.get(w.id) ?? 0}
          onPress={() => {
            close();
            void moveNote(note, w);
          }}
        />
      ))}
      <View style={s.sep} />
      <PickRow
        lead="plus"
        label="New workspace…"
        onPress={() =>
          workspaceSheets.set({ move: null, dialog: { kind: 'new', moveId: note.id } })
        }
      />
    </View>
  );
}

/** Board 38: where a note can go; a tap moves it and closes the list. */
export function MoveSheet() {
  const { move } = useStore(workspaceSheets);
  const { all } = useNotes();
  const note = all.find((n) => n.id === move) ?? null;
  // the last note stays while the sheet slides away, so it does not empty on the way out
  const last = useRef(note);
  if (note) last.current = note;
  return (
    <Sheet visible={note !== null} onClose={close} label="Move to workspace">
      {last.current ? <Rows note={last.current} /> : null}
    </Sheet>
  );
}
