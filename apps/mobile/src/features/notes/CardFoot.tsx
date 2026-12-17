import { View } from 'react-native';
import { splitTitle } from '@cache/core';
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
 * The last line of a card: its meta, or the split mark while two versions wait for a choice, then
 * the faint workspace name (Archive and Trash only) and the eye-off of an item kept out of AI.
 */
export function CardFoot({
  items,
  conflicted,
  place,
  kept,
}: {
  items: string[];
  conflicted: boolean;
  place: string | undefined;
  kept: boolean;
}) {
  const s = useStyles();
  const { c } = s.theme;
  return (
    <View style={s.meta}>
      {conflicted ? (
        <View style={s.mark}>
          <Icon name="warn" size={14} color={c.warn} />
          <Txt size={12} tone="warn">
            {splitTitle}
          </Txt>
        </View>
      ) : (
        items.map((text) => (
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
      {kept ? (
        <View style={s.kept} accessibilityLabel="Kept out of AI" accessibilityRole="image">
          <Icon name="eye-off" size={14} color={c.faint} />
        </View>
      ) : null}
    </View>
  );
}
