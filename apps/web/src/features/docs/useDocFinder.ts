import type { RefObject } from 'react';
import { maskImageLines } from '@cache/core';
import type { LineMatch } from '../find/findInLines';
import { useRegisterFinder } from '../find/openFinder';
import { tintRows } from '../../lib/tintRows';
import { selectInRow } from '../notes/rowCaret';
import { readText } from './lineText';
import type { DocEditor } from './useDocEditor';

/** Lets Ctrl F search the open doc and go to a match: the line opens for editing with it selected. */
export function useDocFinder(
  root: RefObject<HTMLElement>,
  editor: DocEditor,
  active: boolean,
): void {
  useRegisterFinder(
    {
    kind: 'doc',
    root: () => root.current,
    // token lines are blanked, so their ids are never found
    lines: () => maskImageLines(editor.lines.join('\n')).split('\n'),
    goto: (m: LineMatch) => {
      editor.activate(m.line, m.start);
      // the line is an editable element after the next render
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          const row = root.current?.querySelector<HTMLElement>(`[data-row="${m.line}"]`);
          if (!row) return;
          const ed = row.querySelector<HTMLElement>('.ed');
          // a table cell holds only its own text: there the caret stays where activate put it
          if (ed && readText(ed) === editor.lines[m.line]) {
            selectInRow(ed, m.start, m.end);
          }
          tintRows([row]);
        }),
      );
    },
    },
    active,
  );
}
