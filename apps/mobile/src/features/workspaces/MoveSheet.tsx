import { useEffect, useRef } from 'react';
import { ScrollView, View, useWindowDimensions } from 'react-native';
import {
  menuHead,
  moveHead,
  moveTargets,
  workspaceOf,
  type ContentTable,
  type Doc,
  type Note,
} from '@cache/core';
import { useStore } from '../../lib/store';
import { space } from '../../theme/theme';
import { makeStyles } from '../../theme/useStyles';
import { PickRow } from '../../ui/PickRow';
import { Sheet } from '../../ui/Sheet';
import { Txt } from '../../ui/Txt';
import { useDocs } from '../docs/useDocs';
import { useNotes } from '../notes/useNotes';
import { useCurrentWorkspace } from './useCurrentWorkspace';
import { useWorkspaceCounts } from './useWorkspaceCounts';
import { moveItem } from './workspaceActions';
import { workspaceSheets } from './workspaceSheets';

const useStyles = makeStyles(({ c }) => ({
  head: { paddingHorizontal: space.s4, paddingTop: space.s2, paddingBottom: space.s1 },
  sep: { height: 1, marginVertical: space.s1, marginHorizontal: space.s4, backgroundColor: c.line },
}));

const close = () => workspaceSheets.set({ move: null });

type Target = { table: 'notes'; item: Note } | { table: 'docs'; item: Doc };

const headOf = (t: Target): string =>
  t.table === 'notes' ? menuHead(t.item) : t.item.title || 'Doc';

function Rows({ target }: { target: Target }) {
  const s = useStyles();
  const { workspaces } = useNotes();
  const counts = useWorkspaceCounts();
  const { ready } = useCurrentWorkspace();
  const max = useWindowDimensions().height * 0.5;
  const here = workspaceOf({ workspace_id: target.item.workspaceId }, workspaces.all);
  const table: ContentTable = target.table;
  return (
    <View>
      <Txt size={12} tone="faint" numberOfLines={1} style={s.head}>
        {moveHead(headOf(target))}
      </Txt>
      <ScrollView style={{ maxHeight: max }} accessibilityRole="menu">
        {moveTargets(workspaces.live, here).map((w) => (
          <PickRow
            key={w.id}
            lead="workspace"
            label={w.name}
            fallback="Workspace"
            count={counts.get(w.id) ?? 0}
            onPress={() => {
              close();
              void moveItem(table, target.item, w);
            }}
          />
        ))}
      </ScrollView>
      <View style={s.sep} />
      <PickRow
        lead="plus"
        label="New workspace…"
        disabled={!ready}
        onPress={() =>
          workspaceSheets.set({
            move: null,
            dialog: { kind: 'new', move: { table, id: target.item.id } },
          })
        }
      />
    </View>
  );
}

/** Board 38: where a note or doc can go; a tap moves it and closes the list. */
export function MoveSheet() {
  const { move } = useStore(workspaceSheets);
  const notes = useNotes().all;
  const docs = useDocs('notes').all;
  let target: Target | null = null;
  if (move?.table === 'notes') {
    const found = notes.find((n) => n.id === move.id);
    if (found && !found.trashedAt) target = { table: 'notes', item: found };
  } else if (move?.table === 'docs') {
    const found = docs.find((d) => d.id === move.id);
    if (found && !found.trashedAt) target = { table: 'docs', item: found };
  }
  // trashed or gone (here or on another device) while the list was open: nothing left to move
  useEffect(() => {
    if (move !== null && !target) close();
  }, [move, target]);
  // the last target stays while the sheet slides away, so it does not empty on the way out
  const last = useRef(target);
  if (target) last.current = target;
  return (
    <Sheet visible={target !== null} onClose={close} label="Move to workspace">
      {last.current ? <Rows target={last.current} /> : null}
    </Sheet>
  );
}
