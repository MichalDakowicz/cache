import { useEffect, useLayoutEffect, useRef } from 'react';
import { Icon } from '../../ui/Icon';
import { Caption } from './Caption';
import { useImageState } from './useImageState';
import { useImageUrl } from './useImageUrl';
import { useViewerKeys } from './useViewerKeys';
import { closeViewerMotion, fadeIn, openViewerMotion } from './viewerFlip';
import type { Viewer, ViewerShown } from './useViewer';
import type { ImageOps } from './types';

const thumbOf = (id: string) => document.querySelector(`[data-image-id="${id}"] .pic`);

interface Props {
  viewer: Viewer;
  ops: ImageOps;
  shown: ViewerShown;
}

export function ViewerDialog({ viewer, ops, shown }: Props) {
  const token = shown.list[shown.at]!;
  const { pipeline, status } = useImageState(token.id);
  const url = useImageUrl(pipeline, token.id, status);
  const box = useRef<HTMLDivElement>(null);
  const opened = useRef(false);
  const last = useRef(token.id);
  useViewerKeys(box, viewer, ops, token.id);

  useLayoutEffect(() => {
    const caption = box.current?.querySelector<HTMLElement>('.viewer-cap');
    (shown.caption ? caption : box.current)?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    if (last.current === token.id) return;
    last.current = token.id;
    const stage = box.current?.querySelector('.viewer-stage');
    if (stage) fadeIn(stage);
  }, [token.id]);
  useEffect(() => {
    if (!viewer.closing || !box.current) return;
    closeViewerMotion(box.current, thumbOf(token.id), viewer.done);
  }, [viewer.closing]);

  const more = (x: number, y: number) => ops.menu(token.id, x, y);

  return (
    <div
      ref={box}
      className="viewer"
      role="dialog"
      aria-label="Image"
      aria-modal="true"
      tabIndex={-1}
    >
      <div className="viewer-scrim" onClick={() => viewer.close()} />
      <div
        className="viewer-stage"
        onContextMenu={(e) => {
          if ((e.target as Element).closest('.viewer-cap')) return;
          e.preventDefault();
          e.stopPropagation();
          more(e.clientX, e.clientY);
        }}
      >
        <div className="pic viewer-pic">
          {url && (
            <img
              src={url}
              alt={token.caption || 'Image'}
              draggable={false}
              // the motion needs the picture's real shape, so it starts once that is known
              onLoad={({ currentTarget: img }) => {
                if (img.naturalWidth && img.naturalHeight) {
                  const pic = img.parentElement as HTMLElement;
                  pic.style.setProperty('--ar', `${img.naturalWidth / img.naturalHeight}`);
                }
                if (opened.current || !box.current) return;
                opened.current = true;
                openViewerMotion(box.current, thumbOf(token.id));
              }}
            />
          )}
        </div>
        <Caption
          key={token.id}
          as="p"
          className="viewer-cap"
          text={token.caption}
          onSave={(t) => ops.caption(token.id, t)}
        />
      </div>
      <button
        className="icon-btn viewer-nav prev"
        title="Previous"
        disabled={shown.at === 0}
        onClick={() => viewer.step(-1)}
      >
        <Icon name="back" />
      </button>
      <button
        className="icon-btn viewer-nav next"
        title="Next"
        disabled={shown.at === shown.list.length - 1}
        onClick={() => viewer.step(1)}
      >
        <Icon name="chevron" />
      </button>
      <div className="viewer-corner">
        <button
          className="icon-btn"
          title="More"
          onClick={(e) => {
            const at = e.currentTarget.getBoundingClientRect();
            more(at.left, at.bottom + 4);
          }}
        >
          <Icon name="more" />
        </button>
        <button className="icon-btn" title="Close" onClick={() => viewer.close()}>
          <Icon name="close" />
        </button>
      </div>
    </div>
  );
}
