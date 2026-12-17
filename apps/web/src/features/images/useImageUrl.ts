import { useEffect, useState } from 'react';
import type { ImagePipeline, ImageStatus } from '@cache/core';
import { previewUrl } from './previews';

/** An object URL of the display copy on this device, or null. */
export function useImageUrl(
  pipeline: ImagePipeline | null,
  id: string,
  status: ImageStatus | null,
): string | null {
  const [made, setMade] = useState<{ id: string; url: string } | null>(null);
  // the statuses between saved and uploaded all mean the same file is here
  const here = status !== null && status !== 'missing';

  useEffect(() => {
    if (!pipeline || !here) return;
    let url: string | null = null;
    let live = true;
    void pipeline.display(id).then(
      (file) => {
        if (!live || !file) return;
        url = URL.createObjectURL(new Blob([file.bytes as BlobPart], { type: file.mime }));
        setMade({ id, url });
      },
      () => undefined,
    );
    return () => {
      live = false;
      setMade(null);
      if (url) URL.revokeObjectURL(url);
    };
  }, [pipeline, id, here]);

  return made?.id === id ? made.url : previewUrl(id);
}
