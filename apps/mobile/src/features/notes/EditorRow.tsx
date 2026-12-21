import { useEffect, useRef, useState } from 'react';
import { Pressable, TextInput, View, type TextInputInstance } from 'react-native';
import type { bodyBlocks } from '@cache/core';
import { PasteImageView } from '../../../modules/paste-image';
import { REFUSED } from '../images/addImages';
import { guardPaste } from '../images/pasteGuard';
import { deleteCacheFile } from '../../native/cacheDir';
import { sessionGuard } from '../sync/syncInstance';
import type { PickedImage } from '../images/types';
import { toast } from '../../ui/Toast';
import { createEnterOnce } from '../../lib/enterOnce';
import { enterAgain } from '../../native/hardwareEnter';
import { font } from '../../theme/fonts';
import { makeStyles } from '../../theme/useStyles';
import { Txt } from '../../ui/Txt';
import type { RowsEditor } from './useRowsEditor';
import { caretProps } from '../../theme/caretProps';

const useStyles = makeStyles(({ c }) => ({
  line: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  box: { borderRadius: 5, borderWidth: 1.5, borderColor: c.faint },
  boxDone: { backgroundColor: c.faint },
  dot: { width: 4, height: 4, borderRadius: 2, backgroundColor: c.faint },
  paste: { flex: 1 },
  input: { padding: 0, margin: 0, textAlignVertical: 'top' },
}));

interface Props {
  row: bodyBlocks.Row;
  /** The number or letter of an ordered row. */
  label: string;
  editor: RowsEditor;
  size: number;
  indent: number;
  placeholder: string | undefined;
  autoFocus: boolean;
  onFocused: (id: number | null) => void;
  /** The keyboard (or the clipboard) sent a picture into this row. */
  onPasteImage: (id: number, image: PickedImage) => void;
}

/** One line of a note: its mark (box, dot, number) and the text input beside it. */
export function EditorRow({
  row,
  label,
  editor,
  size,
  indent,
  placeholder,
  autoFocus,
  onFocused,
  onPasteImage,
}: Props) {
  const s = useStyles();
  const { c } = s.theme;
  const input = useRef<TextInputInstance>(null);
  const [once] = useState(createEnterOnce);
  const ask = editor.focus?.id === row.id ? editor.focus : null;
  const line = Math.round(size * 1.65);
  const box = size >= 15 ? 18 : 16;
  // the sign-in this row was drawn in: a paste handed over after it ended is deleted
  const [live] = useState(sessionGuard);
  const pasted = guardPaste(
    live,
    (image: PickedImage) => onPasteImage(row.id, image),
    deleteCacheFile,
  );

  // a structural edit (Enter, Backspace, a typed mark) says where the caret goes
  useEffect(() => {
    if (!ask) return;
    once.arm();
    const at = Math.min(ask.offset, row.text.length);
    const timer = setTimeout(() => {
      input.current?.focus();
      input.current?.setSelection(at, at);
    }, 0);
    return () => clearTimeout(timer);
  }, [ask?.n]);

  const done = row.check && row.done;
  return (
    <View style={[s.line, { marginLeft: indent }]}>
      {row.check ? (
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: row.done }}
          hitSlop={12}
          style={{ height: line, justifyContent: 'center' }}
          onPress={() => editor.toggle(row.id)}
        >
          <View style={[s.box, { width: box, height: box }, row.done && s.boxDone]} />
        </Pressable>
      ) : row.bullet ? (
        <View style={{ height: line, width: 14, justifyContent: 'center', alignItems: 'center' }}>
          <View style={s.dot} />
        </View>
      ) : row.ordered ? (
        <Txt size={size} tone="faint" style={{ lineHeight: line, minWidth: 18 }}>
          {label}.
        </Txt>
      ) : null}
      <PasteImageView
        style={s.paste}
        onImage={(e) => pasted({ ...e.nativeEvent, name: null })}
        onImageError={(e) =>
          toast(e.nativeEvent.reason === 'too-large' ? REFUSED['too-big'] : REFUSED.unsupported)
        }
      >
        <TextInput
          ref={input}
          value={row.text}
          multiline
          submitBehavior="submit"
          scrollEnabled={false}
          autoFocus={autoFocus}
          placeholder={placeholder}
          placeholderTextColor={c.faint}
          {...caretProps(c)}
          accessibilityLabel="Note text"
          onChangeText={(text) => editor.onText(row.id, text)}
          onSelectionChange={(e) =>
            editor.onSelection(row.id, e.nativeEvent.selection.start, e.nativeEvent.selection.end)
          }
          onSubmitEditing={() =>
            once.take() ? editor.enter(row.id) : enterAgain(editor.enterAgain)
          }
          onKeyPress={(e) => {
            if (e.nativeEvent.key === 'Backspace') editor.backspace(row.id);
          }}
          onFocus={() => {
            once.arm();
            editor.onFocus(row.id);
            onFocused(row.id);
          }}
          onBlur={() => onFocused(null)}
          style={[
            s.input,
            {
              fontFamily: font(400),
              fontSize: size,
              lineHeight: line,
              color: done ? c.faint : c.soft,
              textDecorationLine: done ? 'line-through' : 'none',
            },
          ]}
        />
      </PasteImageView>
    </View>
  );
}
