import { Icon } from '../../ui/Icon';
import { useImageState } from './useImageState';
import { useImageUrl } from './useImageUrl';
import type { ImageOps } from './types';

interface Props {
  id: string;
  caption: string;
  ops: ImageOps;
  /** False on attachments: right-click or the viewer. */
  more?: boolean;
}

/** The picture itself with its upload or download state. */
export function ImagePic({ id, caption, ops, more = true }: Props) {
  const { pipeline, status, offline, waiting } = useImageState(id);
  const url = useImageUrl(pipeline, id, status);

  if (status === 'missing' && offline && !url) {
    return (
      <div className="pic missing">
        <Icon name="download" />
        <span className="t">Not on this device yet</span>
        <span className="s">Downloads when you&apos;re back online</span>
      </div>
    );
  }
  return (
    <div className="pic" onClick={() => url && ops.open(id)}>
      {url && <img src={url} alt={caption || 'Image'} draggable={false} />}
      {more && (
        <button
          className="icon-btn sm"
          title="More"
          onClick={(e) => {
            e.stopPropagation();
            const at = e.currentTarget.getBoundingClientRect();
            ops.menu(id, at.left, at.bottom + 4);
          }}
        >
          <Icon name="more" />
        </button>
      )}
      {waiting && (
        <span className="pic-state">
          <Icon name="upload" />
          Waiting for connection
        </span>
      )}
      {status === 'failed' && (
        <span className="pic-state warn">
          <Icon name="warn" />
          Didn&apos;t upload
          <button
            onClick={(e) => {
              e.stopPropagation();
              pipeline?.retryImage(id);
            }}
          >
            Try again
          </button>
        </span>
      )}
    </div>
  );
}
