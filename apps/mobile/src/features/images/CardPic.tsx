import { useContext } from 'react';
import { Image, View } from 'react-native';
import { radius } from '../../theme/theme';
import { makeStyles } from '../../theme/useStyles';
import { CardImages } from '../notes/cardImages';
import { Txt } from '../../ui/Txt';
import { useImageState } from './useImageState';
import { useImageUri } from './useImageUri';

const useStyles = makeStyles(({ c }) => ({
  pic: { flex: 1, borderRadius: radius.r2, overflow: 'hidden', backgroundColor: c.panel },
  more: {
    ...({ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 } as const),
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.glassFill,
  },
}));

/** One cropped picture of a card; `more` is how many headers the card does not show. */
export function CardPic({ id, more }: { id: string; more: number }) {
  const s = useStyles();
  const mounted = useContext(CardImages);
  const { status } = useImageState(id);
  const uri = useImageUri(id, status);
  return (
    <View style={s.pic}>
      {uri && mounted ? (
        <Image
          source={{ uri }}
          style={{ flex: 1 }}
          resizeMode="cover"
          accessibilityIgnoresInvertColors
        />
      ) : null}
      {more > 0 ? (
        <View style={s.more}>
          <Txt size={14} weight={600}>
            +{more}
          </Txt>
        </View>
      ) : null}
    </View>
  );
}
