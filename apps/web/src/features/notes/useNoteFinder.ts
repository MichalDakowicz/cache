import type { RefObject } from 'react';
import type { LineMatch } from '../find/findInLines';
import { useRegisterFinder } from '../find/openFinder';
import { tintRows } from '../../lib/tintRows';
import { selectInRow } from './rowCaret';

const NBSP = new RegExp(String.fromCharCode(160), 'g');

/** The title, then every row of the body, as they are on the page now. */
const partsOf = (root: HTMLElement | null) =>
  Array.from(root?.querySelectorAll<HTMLElement>('.sheet-title, .body .rt') ?? []);

/** Lets Ctrl F search the open note and go to a match in its title or one of its rows. */
export function useNoteFinder(root: RefObject<HTMLElement>, active: boolean): void {
  useRegisterFinder(
    {
      kind: 'note',
      root: () => root.current,
      lines: () => partsOf(root.current).map((el) => (el.textContent ?? '').replace(NBSP, ' ')),
      goto: (m: LineMatch) => {
        const el = partsOf(root.current)[m.line];
        if (!el) return;
        selectInRow(el, m.start, m.end);
        tintRows([el.closest<HTMLElement>('.row') ?? el]);
      },
    },
    active,
  );
}
