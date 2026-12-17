import { View } from 'react-native';
import { cardPicList } from '../../lib/cardMeta';
import { space } from '../../theme/theme';
import { CardPic } from './CardPic';

/** Board 45: header images on top of a card (two at most, +N on the last), else the first in the text. */
export function CardPics({ pics, firstTextPic }: { pics: string[]; firstTextPic: string | null }) {
  const shown = cardPicList(pics, firstTextPic);
  if (!shown.length) return null;
  return (
    <View
      style={{
        flexDirection: 'row',
        gap: space.s1,
        height: shown.length === 1 ? 96 : 72,
        marginBottom: space.s3,
      }}
    >
      {shown.map((p) => (
        <CardPic key={p.id} id={p.id} more={p.more} />
      ))}
    </View>
  );
}
