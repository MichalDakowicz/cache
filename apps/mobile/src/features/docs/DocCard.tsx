import { memo } from 'react';
import { Pressable, View } from 'react-native';
import { badgeLabel, cardPics, docExcerpt, type Doc } from '@cache/core';
import { docMeta } from '../../lib/cardMeta';
import { radius, space } from '../../theme/theme';
import { makeStyles } from '../../theme/useStyles';
import { Icon } from '../../ui/Icon';
import { Txt } from '../../ui/Txt';
import { CardPics } from '../images/CardPics';
import { CardFoot } from '../notes/CardFoot';
import type { Origin } from '../notes/noteNav';
import { sameStyle } from '../notes/sameStyle';
import { useMeasured } from '../notes/useMeasured';

const useStyles = makeStyles(({ c }) => ({
  doc: {
    padding: space.s3,
    borderRadius: radius.r3,
    backgroundColor: c.tile,
    borderWidth: 1,
    borderColor: c.line,
  },
  badge: { flexDirection: 'row', alignItems: 'center', gap: space.s2, marginBottom: space.s2 },
}));

export interface DocCardHandlers {
  /** A tap: the doc opens, growing from where the card is. */
  onOpen: (doc: Doc, from: Origin) => void;
  /** A long press: the menu grows from the finger; `at` is where it is. */
  onMenu: (doc: Doc, from: Origin, at: { x: number; y: number }) => void;
}

interface DocCardProps {
  doc: Doc;
  onLayoutHeight: (id: string, height: number) => void;
  style: object;
  /** Left out for a copy of the card that only decorates (the lifted card behind a menu). */
  handlers?: DocCardHandlers | undefined;
  /** Two versions wait for a choice: the card says so in place of its tags and age. */
  conflicted?: boolean | undefined;
  /** The server refused its last edit for good: the card says so there instead. */
  refused?: boolean | undefined;
  /** The workspace the doc is in, faint after its age; Trash only. */
  place?: string | undefined;
}

const sameCard = (a: DocCardProps, b: DocCardProps): boolean =>
  a.doc === b.doc &&
  a.handlers === b.handlers &&
  a.onLayoutHeight === b.onLayoutHeight &&
  a.conflicted === b.conflicted &&
  a.refused === b.refused &&
  a.place === b.place &&
  sameStyle(a.style, b.style);

/** One doc as a card of the grid (board 26): the badge first, then its title and a few lines. */
export const DocCard = memo(function DocCard({
  doc,
  onLayoutHeight,
  style,
  handlers,
  conflicted = false,
  refused = false,
  place,
}: DocCardProps) {
  const s = useStyles();
  const { c } = s.theme;
  const { ref, measured } = useMeasured();
  const excerpt = docExcerpt(doc.body);
  const { pics, firstTextPic } = cardPics(doc.body);

  return (
    <Pressable
      ref={ref}
      accessibilityRole="button"
      disabled={!handlers}
      delayLongPress={350}
      style={[s.doc, style]}
      onLayout={(e) => onLayoutHeight(doc.id, e.nativeEvent.layout.height)}
      onPress={measured((from) => handlers?.onOpen(doc, from))}
      onLongPress={measured((from, at) => handlers?.onMenu(doc, from, at))}
    >
      <CardPics pics={pics} firstTextPic={firstTextPic} />
      <View style={s.badge}>
        <Icon name="doc" size={14} color={c.dim} />
        <Txt size={12} tone="dim">
          {badgeLabel(doc.body)}
        </Txt>
      </View>
      {doc.title ? (
        <Txt size={14} weight={600} heading lh={1.4} style={{ marginBottom: space.s2 }}>
          {doc.title}
        </Txt>
      ) : null}
      {excerpt ? (
        <Txt size={13.5} tone="soft" lh={1.55}>
          {excerpt}
        </Txt>
      ) : null}
      <CardFoot
        items={docMeta(doc)}
        conflicted={conflicted}
        refused={refused}
        place={place}
        kept={doc.aiExcluded}
      />
    </Pressable>
  );
}, sameCard);
