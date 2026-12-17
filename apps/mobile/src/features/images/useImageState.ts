import { useCallback, useSyncExternalStore } from 'react';
import type { ImagePipeline, ImageStatus } from '@cache/core';
import { useAfterDelay } from '../../ui/useAfterDelay';
import { useSyncStatus } from '../sync/useSyncStatus';
import { usePipeline } from './usePipeline';

export const WAITING_AFTER_MS = 2000;

export interface ImageStateValue {
  pipeline: ImagePipeline | null;
  /** Null until the pipeline is up: nothing is known yet. */
  status: ImageStatus | null;
  offline: boolean;
  /** Not uploaded, for two seconds or more, and not because an upload is merely slow. */
  waiting: boolean;
}

export function useImageState(id: string): ImageStateValue {
  const pipeline = usePipeline();
  const offline = useSyncStatus().status.offline;
  const subscribe = useCallback(
    (notify: () => void) =>
      pipeline?.subscribe((changed) => changed === id && notify()) ?? (() => undefined),
    [pipeline, id],
  );
  const status = useSyncExternalStore(subscribe, () => pipeline?.imageStatus(id) ?? null);
  const waiting = useAfterDelay(
    status === 'local' || (offline && status === 'uploading'),
    WAITING_AFTER_MS,
  );
  return { pipeline, status, offline, waiting };
}
