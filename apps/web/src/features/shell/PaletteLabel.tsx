import { matchRange, type PaletteEntry } from '../../lib/palette';
import { snippetSegments } from '@cache/core';
import { hasHit, highlight } from '../search/highlight';

interface Props {
  entry: PaletteEntry;
  query: string;
  terms: string[];
}

export function PaletteLabel({ entry, query, terms }: Props) {
  if (entry.group === 'Ask') return <>{entry.label}</>;
  if (entry.group === 'Notes') {
    return (
      <>
        {highlight(entry.label, terms).map((s, i) =>
          s.hit ? <mark key={i}>{s.text}</mark> : s.text,
        )}
        {entry.snippet && !hasHit(entry.label, terms) && (
          <span className="s">
            {' — '}
            {snippetSegments(entry.snippet).map((s, i) =>
              s.hit ? <mark key={i}>{s.text}</mark> : s.text,
            )}
          </span>
        )}
      </>
    );
  }
  const range = matchRange(entry.label, query);
  if (!range) return <>{entry.label}</>;
  return (
    <>
      {entry.label.slice(0, range[0])}
      <mark>{entry.label.slice(range[0], range[1])}</mark>
      {entry.label.slice(range[1])}
    </>
  );
}
