import type { ImageStatus } from '@cache/core';
import { displayUri } from '../../native/imageBlobs';

/** The display copy's file once this phone has it; the states between saved and uploaded all mean it is. */
export const useImageUri = (id: string, status: ImageStatus | null): string | null =>
  status !== null && status !== 'missing' ? displayUri(id) : null;
