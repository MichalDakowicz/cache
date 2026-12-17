import type { CardPics as Pics } from '@cache/core';
import { CardPic } from './CardPic';

/** Header images on a card (two at most, the last says +N), else the first in-text image. */
export function CardPics({ pics, firstTextPic }: Pick<Pics, 'pics' | 'firstTextPic'>) {
  const shown = pics.length ? pics.slice(0, 2) : firstTextPic ? [firstTextPic] : [];
  if (!shown.length) return null;
  return (
    <div className="card-pics">
      {shown.map((id, i) => (
        <CardPic key={id} id={id} more={i === 1 ? pics.length - 2 : 0} />
      ))}
    </div>
  );
}
