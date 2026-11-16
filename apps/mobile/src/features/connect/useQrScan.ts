import { useEffect, useRef, type RefObject } from 'react';
import type { CameraView } from 'expo-camera';
import { qrFromJpeg } from './qrFrame';

const EVERY_MS = 400;

/**
 * Looks at the camera about every 400 ms: a small silent still (no shutter sound, no flash), read
 * for a QR code in JS. `onText` gets each code's text until it returns true (accepted).
 */
export function useQrScan(
  camera: RefObject<CameraView | null>,
  ready: boolean,
  onText: (text: string) => boolean,
): void {
  const handler = useRef(onText);
  handler.current = onText;

  useEffect(() => {
    if (!ready) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const look = async () => {
      try {
        const frame = await camera.current?.takePictureAsync({
          base64: true,
          skipProcessing: true,
          shutterSound: false,
          exif: false,
        });
        const text = frame?.base64 ? qrFromJpeg(frame.base64) : null;
        if (!stopped && text && handler.current(text)) return;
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
  }, [camera, ready]);
}
