import { useMemo } from 'react';
import { ScrollView, View, useWindowDimensions } from 'react-native';
import {
  folderOf,
  folderTreeCounts,
  menuHead,
  moveHead,
  moveTree,
  workspaceOf,
  type ContentTable,
  type Doc,
  type Note,
} from '@cache/core';
import { moveRows } from '../../lib/moveTreeRows';
import { space } from '../../theme/theme';
import { makeStyles } from '../../theme/useStyles';
import { PickRow } from '../../ui/PickRow';
import { Txt } from '../../ui/Txt';
import { folderSheets } from '../folders/folderSheets';
import { useNotes } from '../notes/useNotes';
import { useSyncRows } from '../sync/useSyncRows';
import { useCurrentWorkspace } from './useCurrentWorkspace';
import { useWorkspaceCounts } from './useWorkspaceCounts';
import { moveItem } from './workspaceActions';
import { workspaceSheets } from './workspaceSheets';

const useStyles = makeStyles(({ c }) => ({
  head: { paddingHorizontal: space.s4, paddingTop: space.s2, paddingBottom: space.s1 },
  sep: { height: 1, marginVertical: space.s1, marginHorizontal: space.s4, backgroundColor: c.line },
}));

export type MoveTarget = { table: 'notes'; item: Note } | { table: 'docs'; item: Doc };

const headOf = (t: MoveTarget): string =>
  t.table === 'notes' ? menuHead(t.item) : t.item.title || 'Doc';

const close = () => workspaceSheets.set({ move: null });

/** Board 47: every workspace with its folders under it; a tap moves the item and closes the sheet. */
export function MoveRows({ target }: { target: MoveTarget }) {
  const s = useStyles();
  const { workspaces, folders, rows } = useNotes();
  const docRows = useSyncRows('docs').rows;
  const workspaceCounts = useWorkspaceCounts();
  const { ready } = useCurrentWorkspace();
  const max = useWindowDimensions().height * 0.5;
  const table: ContentTable = target.table;
  const workspaceId = workspaceOf({ workspace_id: target.item.workspaceId }, workspaces.all);
  const level = folderOf(target.item, folders);
  const list = useMemo(
    () =>
      moveRows(
        moveTree(workspaces.live, folders, {
          workspaceId,
          folderId: level === 'gone' ? null : level,
        }),
        {
          workspaces: workspaceCounts,
          folders: folderTreeCounts([...rows, ...docRows], folders),
        },
      ),
    [workspaces.live, folders, workspaceId, level, workspaceCounts, rows, docRows],
  );
  const go = (to: { folder: string } | { workspace: string }, name: string) => {
    close();
    void moveItem(table, target.item, to, name);
  };
  return (
    <View>
      <Txt size={12} tone="faint" numberOfLines={1} style={s.head}>
        {moveHead(headOf(target))}
      </Txt>
      <ScrollView style={{ maxHeight: max }} accessibilityRole="menu">
        {list.map((r) => (
          <PickRow
            key={r.key}
            lead={r.kind === 'workspace' ? 'workspace' : 'folder'}
            label={r.name}
            fallback={r.kind === 'workspace' ? 'Workspace' : 'Folder'}
            count={r.count}
            depth={r.depth}
            disabled={r.here}
            onPress={() =>
              go(r.kind === 'workspace' ? { workspace: r.id } : { folder: r.id }, r.name)
            }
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
      <PickRow
        lead="folder"
        label="New folder…"
        disabled={workspaceId === null}
        onPress={() => {
          if (workspaceId === null) return;
          close();
          // at the level the item is in, also deep inside folders
          folderSheets.set({
            dialog: {
              kind: 'new',
              workspace: workspaceId,
              parent: level === 'gone' ? null : level,
              move: { table, id: target.item.id },
            },
          });
        }}
      />
    </View>
  );
}
