import { useSyncExternalStore } from 'react';
import { imagePipeline, onImagePipeline, type ImagePipeline } from '@cache/core';

export function usePipeline(): ImagePipeline | null {
  return useSyncExternalStore(onImagePipeline, imagePipeline);
}
