import { webLinks } from '@cache/core';
import { openLink, opensOnClick, opensOnKey } from '../../lib/openLink';
import { selectionIn } from './rowCaret';
import { linkAt } from './wikiText';

function caretRow(target: EventTarget | null) {
  const row = target instanceof HTMLElement ? target.closest<HTMLElement>('.rt') : null;
  const sel = getSelection();
  if (!row || !sel?.isCollapsed) return null;
  return { text: row.textContent ?? '', offset: selectionIn(row).start };
}

/** The [[link]] the caret sits strictly inside, so clicking next to it still places the caret. */
function linkUnderCaret(target: EventTarget | null): string | null {
  const at = caretRow(target);
  return at ? linkAt(at.text, at.offset) : null;
}

function urlUnderCaret(target: EventTarget | null): string | null {
  const at = caretRow(target);
  return at ? webLinks.linkAtOffset(at.text, at.offset) : null;
}

/**
 * Click opens the [[link]] under the caret; a web link needs Ctrl/Cmd so a plain click still
 * places the caret. Ctrl/Cmd+Enter does the same from the keyboard.
 */
export function useSheetLinks(onLink: (title: string) => void) {
  return {
    onClick: (e: React.MouseEvent) => {
      const title = linkUnderCaret(e.target);
      if (title) return onLink(title);
      if (!opensOnClick(true, e)) return;
      const url = urlUnderCaret(e.target);
      if (url) openLink(url);
    },
    /** The title is plain text, so the caret offset in its one text node says which address was hit. */
    onTitleClick: (e: React.MouseEvent<HTMLElement>) => {
      if (!opensOnClick(true, e)) return;
      const sel = getSelection();
      if (!sel?.isCollapsed || sel.anchorNode?.nodeType !== Node.TEXT_NODE) return;
      if (!e.currentTarget.contains(sel.anchorNode)) return;
      const url = webLinks.linkAtOffset(sel.anchorNode.textContent ?? '', sel.anchorOffset);
      if (url) openLink(url);
    },
    onKeyDown: (e: React.KeyboardEvent) => {
      if (!opensOnKey(e)) return;
      const title = linkUnderCaret(e.target);
      const url = title ? null : urlUnderCaret(e.target);
      if (!title && !url) return;
      e.preventDefault();
      if (title) onLink(title);
      else if (url) openLink(url);
    },
  };
}
