import type { Source } from '@cache/core';

/** The piece as a quiet line: "…text…". */
export const snippetLine = (snippet: string): string => `…${snippet.replace(/\s+/g, ' ').trim()}…`;

interface Props {
  sources: Source[];
  onOpen: (source: Source) => void;
}

export function SourceRows({ sources, onOpen }: Props) {
  return (
    <div className="sources">
      <p className="label">Sources</p>
      {sources.map((s) => (
        <button key={s.n} className="ask-row" onClick={() => onOpen(s)}>
          <span className="mono-badge">{s.n}</span>
          <span className="grow">
            <span className="t">{s.title}</span>
            <span className="s">{snippetLine(s.snippet)}</span>
          </span>
        </button>
      ))}
    </div>
  );
}
