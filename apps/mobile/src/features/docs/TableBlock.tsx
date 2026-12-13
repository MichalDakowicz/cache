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

const useStyles = makeStyles(({ c }) => ({
  wrap: { marginBottom: space.s3, borderRadius: 10, borderWidth: 1, borderColor: c.line },
  picked: { borderColor: c.lineHi },
  row: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: c.line },
  last: { borderBottomWidth: 0 },
  cell: {
    paddingHorizontal: space.s3,
    paddingVertical: space.s2,
    minHeight: 36,
    justifyContent: 'center',
  },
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
 * A table as a grid that scrolls sideways when wider than the screen (board-less, desktop parity).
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
      style={[s.wrap, editor.picked === start && s.picked]}
    >
      <View>
        {view.rows.map((r, ri) => (
          <View key={ri} style={[s.row, ri === view.rows.length - 1 && s.last]}>
            {view.aligns.map((align, i) => {
              const on = active?.row === r.row && active.cell === i;
              return (
                <Pressable
                  key={i}
                  accessibilityLabel="Cell"
                  style={[s.cell, { width: view.widths[i] }]}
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
                      size={14}
                      weight={r.head ? 600 : 400}
                      tone={r.head ? 'text' : 'soft'}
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
