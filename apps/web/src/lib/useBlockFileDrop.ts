import { useEffect } from 'react';

const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes('Files');

/**
 * While a screen that takes dropped files is mounted, a file dropped anywhere else on the page
 * is not opened by the browser. Only file drags; text and links drag as usual.
 */
export function useBlockFileDrop(): void {
  useEffect(() => {
    const over = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      // a drop target has already said yes; everywhere else the cursor says no
      if (!e.defaultPrevented && e.dataTransfer) e.dataTransfer.dropEffect = 'none';
      e.preventDefault();
    };
    const drop = (e: DragEvent) => {
      if (hasFiles(e)) e.preventDefault();
    };
    document.addEventListener('dragover', over);
    document.addEventListener('drop', drop);
    return () => {
      document.removeEventListener('dragover', over);
      document.removeEventListener('drop', drop);
    };
  }, []);
}
