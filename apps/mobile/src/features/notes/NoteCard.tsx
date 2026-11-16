import { memo } from 'react';
import { View } from 'react-native';
import { bulletLines, cardParts, webLinks, type Note } from '@cache/core';
import { native } from '@cache/tokens/native';
import { cardMeta } from '../../lib/cardMeta';
import { radius, space } from '../../theme/theme';
import { makeStyles } from '../../theme/useStyles';
import { Icon } from '../../ui/Icon';
import { Txt } from '../../ui/Txt';

const useStyles = makeStyles(({ c, ink }) => ({
  note: {
    padding: space.s3,
    borderRadius: radius.r3,
    backgroundColor: c.tile,
    borderWidth: 1,
    borderColor: c.line,
  },
  body: { gap: space.s2, maxHeight: 320, overflow: 'hidden' },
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
  const { title, blocks, link } = cardParts(note);
  const alpha = native.tintAlpha[scheme];
  const tinted = note.tint
    ? { backgroundColor: tint(note.tint, alpha.fill), borderColor: tint(note.tint, alpha.border) }
    : null;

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
