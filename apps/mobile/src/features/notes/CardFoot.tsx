import { View } from 'react-native';
import { REFUSED_COPY, splitTitle } from '@cache/core';
import { space } from '../../theme/theme';
import { makeStyles } from '../../theme/useStyles';
import { Icon } from '../../ui/Icon';
import { Txt } from '../../ui/Txt';

const useStyles = makeStyles(() => ({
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

/**
 * The last line of a card: its meta, or what needs the owner (a save the server refused, two
 * versions waiting for a choice), then
 * the faint workspace name (Archive and Trash only) and the eye-off of an item kept out of AI.
 */
export function CardFoot({
  items,
  conflicted,
  refused,
  place,
  kept,
}: {
  items: string[];
  conflicted: boolean;
  refused: boolean;
  place: string | undefined;
  kept: boolean;
}) {
  const s = useStyles();
  const { c } = s.theme;
  // a refused save is the more urgent of the two: the words are only on this phone
  const needs = refused ? REFUSED_COPY : conflicted ? splitTitle : null;
  return (
    <View style={s.meta}>
      {needs ? (
        <View style={s.mark}>
          <Icon name="warn" size={14} color={c.warn} />
          <Txt size={12} tone="warn" style={{ flexShrink: 1 }}>
            {needs}
          </Txt>
        </View>
      ) : (
        items.map((text) => (
          <Txt key={text} size={12} tone="dim">
            {text}
          </Txt>
        ))
      )}
      {place && !needs ? (
        <Txt size={12} tone="faint">
          {place}
        </Txt>
      ) : null}
      {kept ? (
        <View style={s.kept} accessibilityLabel="Kept out of AI" accessibilityRole="image">
          <Icon name="eye-off" size={14} color={c.faint} />
        </View>
      ) : null}
    </View>
  );
}
