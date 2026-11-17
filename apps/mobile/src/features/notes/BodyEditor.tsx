import { useMemo } from 'react';
import { Pressable, View } from 'react-native';
import { bodyBlocks, markers, ruleRows } from '@cache/core';
import { space } from '../../theme/theme';
import { makeStyles } from '../../theme/useStyles';
import { EditorRow } from './EditorRow';
import type { RowsEditor } from './useRowsEditor';

const useStyles = makeStyles(({ c }) => ({
  rule: { height: 1, backgroundColor: c.lineHi },
  ruleHit: { height: 24, justifyContent: 'center' },
}));

interface Props {
  editor: RowsEditor;
  /** The row that has the caret, so a `---` line there shows as typed and elsewhere as a rule. */
  focused: number | null;
  onFocused: (id: number | null) => void;
  /** 15 in an open note, 14 in the capture bar. */
  size?: number;
  placeholder?: string;
  autoFocus?: boolean;
}

/** A note body as rows: ticks inside the note, list marks, and `---` as a thin rule off the caret. */
export function BodyEditor({
  editor,
  focused,
  onFocused,
  size = 15,
  placeholder,
  autoFocus,
}: Props) {
  const s = useStyles();
  const { rows } = editor;
  const rules = ruleRows(rows);
  const labels = useMemo(() => markers(rows), [rows]);
  const gap = size >= 15 ? 10 : 6;
  return (
    <View style={{ gap: rows.length > 1 ? gap / 2 : 0 }}>
      {rows.map((row: bodyBlocks.Row, i) =>
        rules[i] && focused !== row.id ? (
          <Pressable
            key={row.id}
            accessibilityLabel="Rule"
            style={s.ruleHit}
            onPress={() => onFocused(row.id)}
          >
            <View style={s.rule} />
          </Pressable>
        ) : (
          <EditorRow
            key={row.id}
            row={row}
            label={labels[i] ?? ''}
            editor={editor}
            size={size}
            placeholder={rows.length === 1 && i === 0 ? placeholder : undefined}
            autoFocus={autoFocus === true && i === 0}
            onFocused={onFocused}
            indent={row.level * space.s4}
          />
        ),
      )}
    </View>
  );
}
