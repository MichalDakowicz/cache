import { HR } from '../docs/docLines';
import type { Row } from './bodyBlocks';
import { isList } from './orderedMarkers';

const FENCE = /^\s*(```|~~~)/;

/** Which rows are a thematic break (`---`), outside code fences. */
export function ruleRows(rows: Row[]): boolean[] {
  let fenced = false;
  return rows.map((row) => {
    if (isList(row)) return false;
    if (FENCE.test(row.text)) {
      fenced = !fenced;
      return false;
    }
    return !fenced && HR.test(row.text);
  });
}
