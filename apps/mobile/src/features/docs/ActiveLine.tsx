import { useEffect, useRef, useState } from 'react';
import { Keyboard, Text, TextInput, View, type TextInputInstance } from 'react-native';
import { lineType } from '../../lib/docType';
import { createEnterOnce } from '../../lib/enterOnce';
import { enterAgain } from '../../native/hardwareEnter';
import { font } from '../../theme/fonts';
import { caretProps } from '../../theme/caretProps';
import { makeStyles } from '../../theme/useStyles';
import { lineBox } from './docLineStyle';
import type { LineProps } from './lineProps';

const useStyles = makeStyles(() => ({
  input: { flex: 1, padding: 0, margin: 0, textAlignVertical: 'top' },
}));

/**
 * The one line with the caret (board 28): its syntax is the faint prefix (`## `, `- `), the input
 * holds the rest. The prefix is not editable: Backspace at the start of the input drops it.
 */
export function ActiveLine(p: LineProps) {
  const s = useStyles();
  const { c, ink } = s.theme;
  const input = useRef<TextInputInstance>(null);
  const [once] = useState(createEnterOnce);
  /** The input lets go of focus only to take it again: that blur is not the caret leaving. */
  const refocus = useRef(false);
  const { kind, level, row, editor, ask, epoch, act } = p;
  const live = () => editor.current(epoch);
  const prefix = p.text.slice(0, p.marker);
  const rest = p.text.slice(p.marker);
  const t = lineType(kind, level);
  const code = kind === 'code' || kind === 'fence';
  const font0 = {
    fontFamily: font(t.weight, code),
    fontSize: code ? 12.5 : t.size,
    lineHeight: code ? 20 : t.lh,
  };

  // a structural edit (Enter, Backspace, a tap, a typed mark) says where the caret goes
  useEffect(() => {
    if (!ask) return;
    once.arm();
    const at = Math.min(ask.offset, rest.length);
    const timer = setTimeout(() => {
      const el = input.current;
      // Back hid the keyboard but left the input focused: focus() alone would not bring it back
      if (ask.show && el?.isFocused() && !Keyboard.isVisible()) {
        refocus.current = true;
        el.blur();
      }
      el?.focus();
      el?.setSelection(at, at);
    }, 0);
    return () => clearTimeout(timer);
  }, [ask?.n]);

  return (
    <View style={[lineBox(kind, level, p.edge, c, ink(0.04)), { flexDirection: 'row', gap: 0 }]}>
      {prefix ? <Text style={[font0, { color: c.faint }]}>{prefix}</Text> : null}
      <TextInput
        key={epoch}
        ref={input}
        value={rest}
        multiline
        submitBehavior="submit"
        scrollEnabled={false}
        {...caretProps(c)}
        accessibilityLabel="Doc text"
        onChangeText={(text) => live() && editor.onText(row, text)}
        onSelectionChange={(e) =>
          editor.current(epoch, act) &&
          editor.onSelection(e.nativeEvent.selection.start, e.nativeEvent.selection.end)
        }
        onSubmitEditing={() => {
          if (!live()) return;
          if (once.take()) editor.enter(row);
          else enterAgain(editor.enterAgain);
        }}
        onKeyPress={(e) => {
          if (e.nativeEvent.key === 'Backspace' && live()) editor.backspace(row);
        }}
        onFocus={() => {
          // the blur it was waiting for either came before this or never will
          refocus.current = false;
          once.arm();
        }}
        onBlur={() => {
          if (refocus.current) refocus.current = false;
          else editor.blur(act);
        }}
        style={[
          s.input,
          font0,
          { color: kind === 'h' ? c.text : kind === 'fence' ? c.faint : c.soft },
        ]}
      />
    </View>
  );
}
