import { selectionIn } from './rowCaret';
import { linkAt } from './wikiText';

/** The [[link]] the caret sits strictly inside, so clicking next to it still places the caret. */
function linkUnderCaret(target: EventTarget | null): string | null {
  const row = target instanceof HTMLElement ? target.closest<HTMLElement>('.rt') : null;
  const sel = getSelection();
  if (!row || !sel?.isCollapsed) return null;
  return linkAt(row.textContent ?? '', selectionIn(row).start);
}

/** Click opens the link under the caret; Ctrl/Cmd+Enter does the same from the keyboard. */
export function useSheetLinks(onLink: (title: string) => void) {
  return {
    onClick: (e: React.MouseEvent) => {
      const title = linkUnderCaret(e.target);
      if (title) onLink(title);
    },
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key !== 'Enter' || !(e.ctrlKey || e.metaKey)) return;
      const title = linkUnderCaret(e.target);
      if (!title) return;
      e.preventDefault();
      onLink(title);
    },
  };
}
