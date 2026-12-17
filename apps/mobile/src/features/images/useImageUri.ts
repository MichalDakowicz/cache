import type { ImageStatus } from '@cache/core';
import { displayUri } from '../../native/imageBlobs';
import { usePreview } from './previews';

/**
 * The display copy's file once this phone has it (the states between saved and uploaded all mean it
 * is); before that, a picture still waiting in the capture bar shows from the file it came from.
 */
export function useImageUri(id: string, status: ImageStatus | null): string | null {
  const preview = usePreview(id);
  return status !== null && status !== 'missing' ? displayUri(id) : preview;
}
