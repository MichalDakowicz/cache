import { Pressable, ScrollView, View } from 'react-native';
import { cellShown } from '@cache/core';
import { tableView } from '../../lib/docTableView';
import { space } from '../../theme/theme';
import { makeStyles } from '../../theme/useStyles';
import { Txt } from '../../ui/Txt';
import { CellInput } from './CellInput';
import { InlineText } from './InlineText';
import type { DocEditorApi } from './useDocEditor';
import type { Measurable } from './useDocScroll';

const useStyles = makeStyles(({ c, ink }) => ({
  wrap: { marginBottom: space.s3 },
  fill: { flexGrow: 1 },
  picked: { backgroundColor: ink(0.08) },
  row: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: c.line },
  cell: { paddingVertical: space.s2, paddingRight: space.s4, minHeight: 36 },
  lastCell: { paddingRight: 0 },
}));

interface Props {
  lines: string[];
  start: number;
  end: number;
  editor: DocEditorApi;
  onLink: (title: string) => void;
  /** Scrolls the doc so a cell's input is in view. */
  reveal: (node: Measurable | null) => void;
}

/**
 * A table as rules between rows, filling the width like the web's and scrolling sideways when
 * wider than the screen.
 * A tap puts the caret in a cell, which is edited in place; the doc keeps the pipe rows.
 */
// shortcut: every row of a table is drawn at once, fine for tables of a few hundred rows; draw rows
// lazily when docs with much longer tables turn up
export function TableBlock({ lines, start, end, editor, onLink, reveal }: Props) {
  const s = useStyles();
  const view = tableView(lines, start, end);
  const { active, ask } = editor;
  return (
    <ScrollView
      horizontal
      nestedScrollEnabled
      keyboardShouldPersistTaps="handled"
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={s.fill}
      style={s.wrap}
    >
      <View style={[s.fill, editor.picked === start && s.picked]}>
        {view.rows.map((r, ri) => (
          <View key={ri} style={s.row}>
            {view.aligns.map((align, i) => {
              const on = active?.row === r.row && active.cell === i;
              return (
                <Pressable
                  key={i}
                  accessibilityLabel="Cell"
                  style={[
                    s.cell,
                    i === view.aligns.length - 1 && s.lastCell,
                    { flexGrow: 1, flexBasis: view.widths[i] },
                  ]}
                  onPress={() => editor.activateCell(r.row, i)}
                >
                  {on ? (
                    <CellInput
                      key={editor.epoch}
                      line={lines[r.row] ?? ''}
                      row={r.row}
                      cell={i}
                      head={r.head}
                      align={align}
                      ask={ask}
                      epoch={editor.epoch}
                      act={editor.act}
                      reveal={reveal}
                      editor={editor}
                    />
                  ) : (
                    <Txt
                      size={r.head ? 12 : 14}
                      weight={r.head ? 500 : 400}
                      tone={r.head ? 'dim' : 'soft'}
                      align={align ?? 'left'}
                      lh={1.45}
                    >
                      <InlineText line={cellShown(r.cells[i] ?? '')} from={0} onLink={onLink} />
                    </Txt>
                  )}
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}
