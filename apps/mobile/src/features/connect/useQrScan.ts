import { useEffect, useRef, type RefObject } from 'react';
import type { CameraView } from 'expo-camera';
import { useForeground } from '../../native/appState';
import { deleteCacheFile } from '../../native/cacheDir';
import { qrFromJpeg } from './qrFrame';

const EVERY_MS = 400;
/** A capture that never settles must not stall the loop. */
const CAPTURE_TIMEOUT_MS = 3000;

const TIMED_OUT = Symbol('timed out');

/**
 * Looks at the camera about every 400 ms: a small silent still (no shutter sound, no flash), read
 * for a QR code in JS. `onText` gets each code's text until it returns true (accepted). One look at
 * a time; each frame file is deleted as soon as it has been read; nothing runs while the app is in
 * the background or the screen is gone.
 */
export function useQrScan(
  camera: RefObject<CameraView | null>,
  ready: boolean,
  onText: (text: string) => boolean,
): void {
  const handler = useRef(onText);
  handler.current = onText;
  const foreground = useForeground();

  useEffect(() => {
    if (!ready || !foreground) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const look = async () => {
      try {
        const capture = camera.current?.takePictureAsync({
          base64: true,
          skipProcessing: true,
          shutterSound: false,
          exif: false,
        });
        // a frame that arrives after the timeout is still deleted
        void capture?.then(
          (late) => deleteCacheFile(late?.uri),
          () => undefined,
        );
        let giveUp: ReturnType<typeof setTimeout> | undefined;
        const frame = await Promise.race([
          capture,
          new Promise<typeof TIMED_OUT>((resolve) => {
            giveUp = setTimeout(() => resolve(TIMED_OUT), CAPTURE_TIMEOUT_MS);
          }),
        ]).finally(() => clearTimeout(giveUp));
        if (frame !== TIMED_OUT && frame?.base64 && !stopped) {
          const text = qrFromJpeg(frame.base64);
          if (text && handler.current(text)) return;
        }
      } catch {
        /* a frame that failed is just the next one */
      }
      if (!stopped) timer = setTimeout(() => void look(), EVERY_MS);
    };
    timer = setTimeout(() => void look(), EVERY_MS);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [camera, ready, foreground]);
}
