import { memo } from 'react';
import { ActiveLine } from './ActiveLine';
import type { LineProps } from './lineProps';
import { ReadLine } from './ReadLine';

/** One line of the doc: an input while it has the caret, otherwise as it reads. */
export const DocLine = memo(function DocLine(p: LineProps) {
  if (p.kind === 'fence' && !p.shown && !p.active) return null;
  return p.active ? <ActiveLine {...p} /> : <ReadLine {...p} />;
});
