import { useCallback, useEffect, useRef, useState, type ClipboardEvent } from 'react';
import { useFileDrop } from '../envs/useFileDrop';
import { secretsSession } from '../lock/secretsSession';
import { qrKeyResult, type QrReason } from '@cache/core';
import { pastedImage } from './pastedImage';
import { readQr } from './readQr';

const isImage = (type: string) => type.startsWith('image/');

function filesOf(data: DataTransfer): File[] {
  const files = Array.from(data.files);
  if (files.length) return files;
  return Array.from(data.items)
    .filter((i) => i.kind === 'file')
    .flatMap((i) => i.getAsFile() ?? []);
}

/**
 * A screenshot of a site's QR code, pasted or dropped on the form, becomes the setup key.
 * Nothing is kept: the key goes to `onKey` and the image is dropped. Ignored while one image is
 * being read, and the result is dropped if the form is gone or secrets closed in the meantime.
 */
export function useQrKey(onKey: (key: string) => void) {
  const [error, setError] = useState<QrReason | null>(null);
  const busy = useRef(false);
  const mounted = useRef(true);
  const latest = useRef(onKey);
  useEffect(() => {
    latest.current = onKey;
  });
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const take = useCallback(async (image: Blob) => {
    if (busy.current || !secretsSession()) return;
    busy.current = true;
    setError(null);
    try {
      const result = qrKeyResult(await readQr(image));
      if (!mounted.current || !secretsSession()) return;
      if (result.ok) {
        setError(null);
        latest.current(result.key);
      } else {
        setError(result.reason);
      }
    } finally {
      busy.current = false;
    }
  }, []);

  const drop = useFileDrop((file) => void take(file), isImage);
  const onPaste = (e: ClipboardEvent) => {
    const data = e.clipboardData;
    const image =
      data && pastedImage(Array.from(data.types), data.getData('text/plain'), filesOf(data));
    if (!image) return;
    e.preventDefault();
    void take(image);
  };

  return {
    over: drop.over,
    error,
    clearError: useCallback(() => setError(null), []),
    pick: take,
    handlers: { ...drop.handlers, onPaste },
  };
}
