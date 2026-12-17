import { useImageState } from './useImageState';
import { useImageUrl } from './useImageUrl';

export function CardPic({ id, more }: { id: string; more: number }) {
  const { pipeline, status } = useImageState(id);
  const url = useImageUrl(pipeline, id, status);
  return (
    <span className="pic">
      {url && <img src={url} alt="" draggable={false} />}
      {more > 0 && <span className="more-n">+{more}</span>}
    </span>
  );
}
