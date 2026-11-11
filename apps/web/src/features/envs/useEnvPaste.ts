import { useEffect, useRef } from 'react';
import { isContextMenuOpen } from '../../ui/menuStore';
import { secretsSession } from '../lock/secretsSession';

const typing = (target: EventTarget | null) =>
  target instanceof HTMLElement && target.matches('input, textarea, select, [contenteditable]');

/**
 * Pasting text anywhere on the page, outside a field, hands it to `onPaste`; the open file is
 * the one it lands in. Nothing happens behind a layer, while locked, or with no file open.
 */
export function useEnvPaste(
  fileId: string | null,
  onPaste: (fileId: string, text: string) => void,
) {
  const latest = useRef({ fileId, onPaste });
  useEffect(() => {
    latest.current = { fileId, onPaste };
  });

  useEffect(() => {
    const onEvent = (e: ClipboardEvent) => {
      const { fileId: id, onPaste: run } = latest.current;
      if (!id || typing(e.target) || isContextMenuOpen() || !secretsSession()) return;
      if (document.querySelector('.palette.show, [aria-modal="true"]')) return;
      const text = e.clipboardData?.getData('text') ?? '';
      if (text) run(id, text);
    };
    document.addEventListener('paste', onEvent);
    return () => document.removeEventListener('paste', onEvent);
  }, []);
}
