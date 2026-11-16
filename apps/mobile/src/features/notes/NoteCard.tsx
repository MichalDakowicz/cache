import { memo, useState } from 'react';
import { View } from 'react-native';
import { bulletLines, cardParts, webLinks, type Note } from '@cache/core';
import { native } from '@cache/tokens/native';
import { cardMeta } from '../../lib/cardMeta';
import { flatten } from '../../lib/color';
import { radius, space } from '../../theme/theme';
import { makeStyles } from '../../theme/useStyles';
import { Fade } from '../../ui/Fade';
import { Icon } from '../../ui/Icon';
import { Txt } from '../../ui/Txt';

/** A long note is cut at this height and fades into the card over the last FADE. */
const BODY_MAX = 320;
const FADE = 48;

const useStyles = makeStyles(({ c, ink }) => ({
  note: {
    padding: space.s3,
    borderRadius: radius.r3,
    backgroundColor: c.tile,
    borderWidth: 1,
    borderColor: c.line,
  },
  body: { maxHeight: BODY_MAX, overflow: 'hidden' },
  bodyInner: { gap: space.s2 },
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: FADE },
  rule: { height: 1, marginVertical: space.s1, backgroundColor: c.lineHi },
  code: {
    paddingVertical: space.s2,
    paddingHorizontal: space.s3,
    borderRadius: radius.r2,
    backgroundColor: ink(0.04),
  },
  checks: { gap: 6 },
  check: { flexDirection: 'row', alignItems: 'flex-start', gap: space.s2 },
  box: {
    width: 14,
    height: 14,
    marginTop: 2,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: c.faint,
  },
  boxDone: { backgroundColor: c.faint },
  link: { flexDirection: 'row', alignItems: 'center', gap: space.s2, marginTop: space.s3 },
  meta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: space.s2,
    marginTop: space.s3,
  },
  kept: { marginLeft: 'auto' },
}));

/** One note as the card of board 09. Read-only: opening and menus come with the notes unit. */
export const NoteCard = memo(function NoteCard({
  note,
  onLayoutHeight,
  style,
}: {
  note: Note;
  onLayoutHeight: (id: string, height: number) => void;
  style: object;
}) {
  const s = useStyles();
  const { c, scheme, tint } = s.theme;
  const [cut, setCut] = useState(false);
  const { title, blocks, link } = cardParts(note);
  const alpha = native.tintAlpha[scheme];
  const tinted = note.tint
    ? { backgroundColor: tint(note.tint, alpha.fill), borderColor: tint(note.tint, alpha.border) }
    : null;
  // the card colour as it really looks (the fill is translucent), so the fade ends in it
  const fill = flatten(note.tint ? tint(note.tint, alpha.fill) : c.tile, c.bg)?.join(',');

  return (
    <View
      style={[s.note, tinted, style]}
      onLayout={(e) => onLayoutHeight(note.id, e.nativeEvent.layout.height)}
    >
      {title ? (
        <Txt size={14} weight={600} heading lh={1.4} style={{ marginBottom: space.s2 }}>
          {title}
        </Txt>
      ) : null}
      {blocks.length > 0 ? (
        <View style={s.body}>
          <View
            style={s.bodyInner}
            onLayout={(e) => setCut(e.nativeEvent.layout.height > BODY_MAX)}
          >
            {blocks.map((block, i) => {
              if (block.kind === 'rule') return <View key={i} style={s.rule} />;
              if (block.kind === 'code') {
                return (
                  <View key={i} style={s.code}>
                    <Txt mono size={12} tone="soft" lh={1.6}>
                      {block.text}
                    </Txt>
                  </View>
                );
              }
              if (block.kind === 'text') {
                return (
                  <Txt key={i} size={13.5} tone="soft" lh={1.55}>
                    {bulletLines(block.text)}
                  </Txt>
                );
              }
              return (
                <View key={i} style={s.checks}>
                  {block.items.map((item, j) => (
                    <View key={j} style={[s.check, { marginLeft: item.level * 16 }]}>
                      <View style={[s.box, item.done && s.boxDone]} />
                      <Txt
                        size={13.5}
                        tone={item.done ? 'faint' : 'soft'}
                        lh={1.45}
                        style={{
                          flex: 1,
                          ...(item.done ? { textDecorationLine: 'line-through' } : {}),
                        }}
                      >
                        {item.text}
                      </Txt>
                    </View>
                  ))}
                </View>
              );
            })}
          </View>
          {cut && fill ? (
            <View style={s.fade} pointerEvents="none">
              <Fade height={FADE} color={fill} direction="down" />
            </View>
          ) : null}
        </View>
      ) : null}
      {link ? (
        <View style={s.link}>
          <Icon name="link" size={14} color={c.dim} />
          <Txt size={12} tone="dim" numberOfLines={1} style={{ flex: 1 }}>
            {webLinks.hostOf(link) ?? link}
          </Txt>
        </View>
      ) : null}
      <View style={s.meta}>
        {cardMeta(note).map((text) => (
          <Txt key={text} size={12} tone="dim">
            {text}
          </Txt>
        ))}
        {note.aiExcluded ? (
          <View style={s.kept} accessibilityLabel="Kept out of AI" accessibilityRole="image">
            <Icon name="eye-off" size={14} color={c.faint} />
          </View>
        ) : null}
      </View>
    </View>
  );
});
