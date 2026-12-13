import { Pressable, Text, View } from 'react-native';
import { font } from '../../theme/fonts';
import { lineType } from '../../lib/docType';
import { makeStyles } from '../../theme/useStyles';
import { InlineText } from './InlineText';
import { lineBox } from './docLineStyle';
import type { LineProps } from './lineProps';

const useStyles = makeStyles(({ c }) => ({
  box: { borderRadius: 5, borderWidth: 1.5, borderColor: c.faint },
  boxDone: { backgroundColor: c.faint },
  dot: { width: 4, height: 4, borderRadius: 2, backgroundColor: c.faint },
  rule: { height: 1, backgroundColor: c.lineHi },
}));

/** A line as it reads: every mark applied, nothing of its syntax showing. A tap puts the caret in it. */
export function ReadLine(p: LineProps) {
  const s = useStyles();
  const { c, ink } = s.theme;
  const { kind, level, text, editor, row } = p;
  const t = lineType(kind, level);
  const go = () => editor.activate(row);
  if (kind === 'blank')
    return <Pressable accessibilityLabel="Write" style={{ height: 12 }} onPress={go} />;
  if (kind === 'hr') {
    return (
      <Pressable
        accessibilityLabel="Rule"
        style={{ height: 24, justifyContent: 'center' }}
        onPress={go}
      >
        <View style={s.rule} />
      </Pressable>
    );
  }
  const code = kind === 'code' || kind === 'fence';
  const list = kind === 'ul' || kind === 'ol' || kind === 'task';
  const faded = kind === 'task' && p.done;
  const color = faded ? c.faint : kind === 'h' ? c.text : kind === 'quote' ? c.dim : c.soft;
  const style = {
    fontFamily: font(t.weight, code),
    fontSize: code ? 12.5 : t.size,
    lineHeight: code ? 20 : t.lh,
    color,
    textDecorationLine: faded ? ('line-through' as const) : ('none' as const),
  };
  const line = Math.round(t.lh);
  return (
    <Pressable
      accessibilityLabel={kind === 'h' ? 'Heading' : 'Line'}
      style={[lineBox(kind, level, p.edge, c, ink(0.04)), list && { marginLeft: level * 20 }]}
      onPress={go}
    >
      {kind === 'task' ? (
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: p.done }}
          hitSlop={12}
          style={{ height: line, justifyContent: 'center' }}
          onPress={() => editor.toggle(row)}
        >
          <View style={[s.box, { width: 18, height: 18 }, p.done && s.boxDone]} />
        </Pressable>
      ) : kind === 'ul' ? (
        <View style={{ height: line, width: 14, justifyContent: 'center', alignItems: 'center' }}>
          <View style={s.dot} />
        </View>
      ) : kind === 'ol' ? (
        <Text style={[style, { color: c.faint, minWidth: 18 }]}>{p.label}.</Text>
      ) : null}
      <Text style={[style, list && { flex: 1 }]}>
        {code ? text : <InlineText line={text} from={p.marker} onLink={p.onLink} />}
      </Text>
    </Pressable>
  );
}
