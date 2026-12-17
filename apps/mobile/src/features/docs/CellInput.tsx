import { useEffect, useRef, useState } from 'react';
import { TextInput, type TextInputInstance } from 'react-native';
import { cellValue } from '@cache/core';
import { createEnterOnce } from '../../lib/enterOnce';
import { enterAgain } from '../../native/hardwareEnter';
import { caretProps } from '../../theme/caretProps';
import { font } from '../../theme/fonts';
import { makeStyles } from '../../theme/useStyles';
import type { DocAsk, DocEditorApi } from './useDocEditor';
import type { Measurable } from './useDocScroll';

const useStyles = makeStyles(() => ({
  input: { padding: 0, margin: 0, lineHeight: 20 },
}));

interface Props {
  line: string;
  row: number;
  cell: number;
  head: boolean;
  align: 'left' | 'center' | 'right' | null;
  ask: DocAsk | null;
  /** The editor's epoch this cell was drawn at: events after the text was replaced are dropped. */
  epoch: number;
  /** The editor's activation this cell was drawn at: selection and blur from an older one are dropped. */
  act: number;
  editor: DocEditorApi;
  /** Scrolls the doc so this cell is in view. */
  reveal: (node: Measurable | null) => void;
}

/**
 * The cell being edited. It keeps its own text: the stored cell is trimmed and its pipes are
 * escaped, so feeding that back would eat a space typed at the end.
 */
export function CellInput(p: Props) {
  const { line, row, cell, head, align, ask, epoch, act, editor, reveal } = p;
  const s = useStyles();
  const { c } = s.theme;
  const input = useRef<TextInputInstance>(null);
  const [text, setText] = useState(() => cellValue(line, cell));
  const [once] = useState(createEnterOnce);
  const live = () => editor.current(epoch);

  useEffect(() => {
    if (!ask) return;
    once.arm();
    const at = Math.min(ask.offset, text.length);
    const timer = setTimeout(() => {
      input.current?.focus();
      input.current?.setSelection(at, at);
      reveal(input.current);
    }, 0);
    return () => clearTimeout(timer);
  }, [ask?.n]);

  return (
    <TextInput
      ref={input}
      value={text}
      multiline
      submitBehavior="submit"
      scrollEnabled={false}
      {...caretProps(c)}
      accessibilityLabel="Cell"
      onChangeText={(next) => {
        if (!live()) return;
        const one = next.replace(/\s*[\r\n]+\s*/g, ' ');
        setText(one);
        editor.onCell(row, cell, one);
      }}
      onSelectionChange={(e) =>
        editor.current(epoch, act) &&
        editor.onSelection(e.nativeEvent.selection.start, e.nativeEvent.selection.end)
      }
      onSubmitEditing={() => {
        if (!live()) return;
        if (once.take()) editor.cellEnter(row, cell);
        else enterAgain(editor.enterAgain);
      }}
      onKeyPress={(e) => {
        if (e.nativeEvent.key === 'Backspace' && live()) editor.cellBackspace(row, cell);
      }}
      onFocus={once.arm}
      onBlur={() => editor.blur(act)}
      style={[
        s.input,
        {
          fontFamily: font(head ? 500 : 400),
          fontSize: head ? 12 : 14,
          color: head ? c.dim : c.soft,
          textAlign: align ?? 'left',
        },
      ]}
    />
  );
}
