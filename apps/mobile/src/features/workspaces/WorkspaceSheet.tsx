import { useRef } from 'react';
import { ScrollView, View, useWindowDimensions } from 'react-native';
import { canDelete, workspaceHead, type Workspace } from '@cache/core';
import { useStore } from '../../lib/store';
import { space } from '../../theme/theme';
import { makeStyles } from '../../theme/useStyles';
import { PickRow } from '../../ui/PickRow';
import { Popover } from '../../ui/Popover';
import { Sheet } from '../../ui/Sheet';
import { Txt } from '../../ui/Txt';
import { folderSheets } from '../folders/folderSheets';
import { useCurrentWorkspace } from './useCurrentWorkspace';
import { useWorkspaceCounts } from './useWorkspaceCounts';
import { askDeleteWorkspace } from './workspaceActions';
import { memory } from './workspaceMemory';
import { workspaceSheets } from './workspaceSheets';

const useStyles = makeStyles(({ c }) => ({
  head: { paddingHorizontal: space.s4, paddingTop: space.s2, paddingBottom: space.s1 },
  sep: { height: 1, marginVertical: space.s1, marginHorizontal: space.s4, backgroundColor: c.line },
}));

const FALLBACK = 'Workspace';
const close = () => workspaceSheets.set({ switcher: false, row: null });
const rename = (id: string) =>
  workspaceSheets.set({ switcher: false, row: null, dialog: { kind: 'rename', id } });
const remove = (w: Workspace) => {
  close();
  void askDeleteWorkspace(w.id);
};

const actionsOf = (w: Workspace) => [
  { name: 'rename', label: 'Rename' },
  ...(canDelete(w) ? [{ name: 'delete', label: 'Delete…' }] : []),
];

function Rows() {
  const s = useStyles();
  const { live, current, ready } = useCurrentWorkspace();
  const counts = useWorkspaceCounts();
  const { row } = useStore(workspaceSheets);
  // the list scrolls inside half the screen; "New workspace…" stays below it, always in reach
  const max = useWindowDimensions().height * 0.5;
  return (
    <View>
      <Txt size={12} tone="faint" style={s.head}>
        {FALLBACK}
      </Txt>
      <ScrollView
        style={{ maxHeight: max }}
        accessibilityRole="radiogroup"
        accessibilityLabel={FALLBACK}
      >
        {live.map((w) => (
          <PickRow
            key={w.id}
            lead="radio"
            checked={w.id === current}
            label={w.name}
            fallback={FALLBACK}
            count={counts.get(w.id) ?? 0}
            held={row?.id === w.id}
            onPress={() => {
              memory.remember(w.id);
              close();
            }}
            onLongPress={(e) =>
              workspaceSheets.set({
                row: { id: w.id, at: { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY } },
              })
            }
            actions={actionsOf(w)}
            onAction={(name) => (name === 'rename' ? rename(w.id) : remove(w))}
          />
        ))}
      </ScrollView>
      <View style={s.sep} />
      <PickRow
        lead="plus"
        label="New workspace…"
        disabled={!ready}
        onPress={() => workspaceSheets.set({ switcher: false, row: null, dialog: { kind: 'new' } })}
      />
      <PickRow
        lead="folder"
        label="New folder…"
        disabled={!ready || current === null}
        onPress={() => {
          if (current === null) return;
          close();
          // the switcher opens only at a workspace's top: the folder goes there
          folderSheets.set({ dialog: { kind: 'new', workspace: current, parent: null } });
        }}
      />
    </View>
  );
}

/** Board 32: the switcher, a bottom sheet; a long press on a row opens its small menu (36). */
export function WorkspaceSheet() {
  const s = useStyles();
  const { switcher, row } = useStore(workspaceSheets);
  const { live, ready } = useCurrentWorkspace();
  const held = live.find((w) => w.id === row?.id) ?? null;
  // the last row's menu stays while it shrinks away
  const last = useRef(held);
  if (held) last.current = held;
  const shown = last.current;
  return (
    <>
      <Sheet visible={switcher && ready} onClose={close} label={FALLBACK}>
        <Rows />
      </Sheet>
      <Popover
        at={held ? (row?.at ?? null) : null}
        onClose={() => workspaceSheets.set({ row: null })}
        label="Workspace menu"
      >
        {shown ? (
          <View>
            <Txt size={12} tone="faint" numberOfLines={1} style={s.head}>
              {workspaceHead(shown)}
            </Txt>
            <PickRow lead="edit" height={44} label="Rename" onPress={() => rename(shown.id)} />
            {canDelete(shown) ? (
              <>
                <View style={s.sep} />
                <PickRow
                  lead="trash"
                  danger
                  height={44}
                  label="Delete…"
                  onPress={() => remove(shown)}
                />
              </>
            ) : null}
          </View>
        ) : null}
      </Popover>
    </>
  );
}
