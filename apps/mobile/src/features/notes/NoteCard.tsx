import { memo, useRef, useState } from 'react';
import { Pressable, View, type GestureResponderEvent, type HostInstance } from 'react-native';
import { bulletLines, cardParts, splitTitle, webLinks, type Note } from '@cache/core';
import { native } from '@cache/tokens/native';
import { cardMeta } from '../../lib/cardMeta';
import { flatten } from '../../lib/color';
import { radius, space } from '../../theme/theme';
import { makeStyles } from '../../theme/useStyles';
import { Fade } from '../../ui/Fade';
import { Icon } from '../../ui/Icon';
import { Txt } from '../../ui/Txt';
import { CardPics } from '../images/CardPics';
import type { Origin } from './noteNav';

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
  mark: { flexDirection: 'row', alignItems: 'center', gap: 6 },
}));

export interface CardHandlers {
  /** A tap: the note opens, growing from where the card is. */
  onOpen: (note: Note, from: Origin) => void;
  /** A long press: the menu grows from the finger; `at` is where it is. */
  onMenu: (note: Note, from: Origin, at: { x: number; y: number }) => void;
}

interface CardProps {
  note: Note;
  onLayoutHeight: (id: string, height: number) => void;
  style: object;
  /** Left out for a copy of the card that only decorates (the lifted card behind a menu). */
  handlers?: CardHandlers | undefined;
  /** Two versions wait for a choice: the card says so in place of its tags and age. */
  conflicted?: boolean | undefined;
  /** The workspace the note is in, faint after its age; Archive and Trash only. */
  place?: string | undefined;
}

/** The grid hands every card a fresh style object: the numbers in it decide, not the object. */
function sameCard(a: CardProps, b: CardProps): boolean {
  const styles = [a.style, b.style] as Record<string, unknown>[];
  const [x = {}, y = {}] = styles;
  const keys = new Set([...Object.keys(x), ...Object.keys(y)]);
  return (
    a.note === b.note &&
    a.handlers === b.handlers &&
    a.onLayoutHeight === b.onLayoutHeight &&
    a.conflicted === b.conflicted &&
    a.place === b.place &&
    [...keys].every((k) => x[k] === y[k])
  );
}

/** One note as the card of board 09: a tap opens it, a long press opens its menu. */
export const NoteCard = memo(function NoteCard({
  note,
  onLayoutHeight,
  style,
  handlers,
  conflicted = false,
  place,
}: CardProps) {
  const s = useStyles();
  const ref = useRef<HostInstance>(null);
  const measured =
    (then: (from: Origin, at: { x: number; y: number }) => void) => (e: GestureResponderEvent) => {
      const at = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY };
      ref.current?.measureInWindow((x, y, w, h) => then({ x, y, w, h }, at));
    };
  const { c, scheme, tint } = s.theme;
  const [cut, setCut] = useState(false);
  const { title, blocks, link, pics, firstTextPic } = cardParts(note);
  const alpha = native.tintAlpha[scheme];
  const tinted = note.tint
    ? { backgroundColor: tint(note.tint, alpha.fill), borderColor: tint(note.tint, alpha.border) }
    : null;
  // the card colour as it really looks (the fill is translucent), so the fade ends in it
  const fill = flatten(note.tint ? tint(note.tint, alpha.fill) : c.tile, c.bg)?.join(',');

  return (
    <Pressable
      ref={ref}
      accessibilityRole="button"
      disabled={!handlers}
      delayLongPress={350}
      style={[s.note, tinted, style]}
      onLayout={(e) => onLayoutHeight(note.id, e.nativeEvent.layout.height)}
      onPress={measured((from) => handlers?.onOpen(note, from))}
      onLongPress={measured((from, at) => handlers?.onMenu(note, from, at))}
    >
      <CardPics pics={pics} firstTextPic={firstTextPic} />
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
        {conflicted ? (
          <View style={s.mark}>
            <Icon name="warn" size={14} color={c.warn} />
            <Txt size={12} tone="warn">
              {splitTitle}
            </Txt>
          </View>
        ) : (
          cardMeta(note, Date.now()).map((text) => (
            <Txt key={text} size={12} tone="dim">
              {text}
            </Txt>
          ))
        )}
        {place && !conflicted ? (
          <Txt size={12} tone="faint">
            {place}
          </Txt>
        ) : null}
        {note.aiExcluded ? (
          <View style={s.kept} accessibilityLabel="Kept out of AI" accessibilityRole="image">
            <Icon name="eye-off" size={14} color={c.faint} />
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}, sameCard);
