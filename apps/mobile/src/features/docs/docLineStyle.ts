import type { DocCodeEdge, DocLineKind } from '@cache/core';
import { lineType } from '../../lib/docType';
import { space } from '../../theme/theme';

/** The box a line sits in: indent for list items, a rail for a quote, a block for code. */
export function lineBox(
  kind: DocLineKind,
  level: number,
  edge: DocCodeEdge,
  c: { line: string; lineHi: string },
  inkFill: string,
) {
  const t = lineType(kind, level);
  const base = { marginTop: t.top, marginBottom: t.bottom };
  if (kind === 'quote') {
    return { ...base, paddingLeft: space.s4, borderLeftWidth: 2, borderLeftColor: c.lineHi };
  }
  if (kind === 'ul' || kind === 'ol' || kind === 'task') {
    return { ...base, flexDirection: 'row' as const, alignItems: 'flex-start' as const, gap: 8 };
  }
  if (kind === 'code' || kind === 'fence') {
    const first = edge === 'first' || edge === 'only';
    const last = edge === 'last' || edge === 'only';
    return {
      backgroundColor: inkFill,
      borderColor: c.line,
      borderLeftWidth: 1,
      borderRightWidth: 1,
      borderTopWidth: first ? 1 : 0,
      borderBottomWidth: last ? 1 : 0,
      borderTopLeftRadius: first ? 10 : 0,
      borderTopRightRadius: first ? 10 : 0,
      borderBottomLeftRadius: last ? 10 : 0,
      borderBottomRightRadius: last ? 10 : 0,
      paddingHorizontal: space.s4,
      paddingTop: first ? space.s3 : 0,
      paddingBottom: last ? space.s3 : 0,
      marginBottom: last ? space.s3 : 0,
    };
  }
  return base;
}
