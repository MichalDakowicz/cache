import type { Source } from '@cache/core';
import { snippetLine } from './snippetText';
import { groupSources, webUrl, type AnySource, type ToolSource, type WebSource } from './sources';

interface Props {
  sources: AnySource[];
  onOpen: (source: Source) => void;
  /** Label the notes as a group even when they are all there is (research answered on this computer). */
  groups?: boolean;
}

function NoteRows({ items, onOpen }: { items: Source[]; onOpen: Props['onOpen'] }) {
  return (
    <>
      {items.map((s) => (
        <button key={s.n} className="ask-row" onClick={() => onOpen(s)}>
          <span className="mono-badge">{s.n}</span>
          <span className="grow">
            <span className="t">{s.title}</span>
            <span className="s">{snippetLine(s.snippet)}</span>
          </span>
        </button>
      ))}
    </>
  );
}

/** A page row is a link to the page, opened in a new tab; the text is only ever text. */
function WebRow({ s }: { s: WebSource }) {
  const url = webUrl(s);
  const line = [s.host, s.snippet.replace(/\s+/g, ' ').trim()].filter(Boolean).join(' · ');
  const body = (
    <>
      <span className="mono-badge">{s.n}</span>
      <span className="grow">
        <span className="t">{s.title || s.host}</span>
        <span className="s web-line">{line}</span>
      </span>
    </>
  );
  return url ? (
    <a className="ask-row" href={url} target="_blank" rel="noopener noreferrer">
      {body}
    </a>
  ) : (
    <div className="ask-row">{body}</div>
  );
}

/** A tool result row: text only, not a link, and it does nothing when clicked. */
function ToolRow({ s }: { s: ToolSource }) {
  return (
    <div className="ask-row tool-row">
      <span className="mono-badge">{s.n}</span>
      <span className="grow">
        <span className="t mono">{`${s.server}.${s.tool}`}</span>
        <span className="s">{s.summary}</span>
      </span>
    </div>
  );
}

/**
 * The sources after an answer. With web pages or tool results among them, notes, pages and tools
 * are labelled groups in one number sequence; with none it is the plain list.
 */
export function SourceRows({ sources, onOpen, groups = false }: Props) {
  const { notes, web, tools, grouped } = groupSources(sources);
  if (!grouped && !groups) {
    return (
      <div className="sources">
        <p className="label">Sources</p>
        <NoteRows items={notes} onOpen={onOpen} />
      </div>
    );
  }
  return (
    <>
      {notes.length > 0 && (
        <div className="sources">
          <p className="label">Notes</p>
          <NoteRows items={notes} onOpen={onOpen} />
        </div>
      )}
      {web.length > 0 && (
        <div className="sources">
          <p className="label">Web</p>
          {web.map((s) => (
            <WebRow key={s.n} s={s} />
          ))}
        </div>
      )}
      {tools.length > 0 && (
        <div className="sources">
          <p className="label">Tools</p>
          {tools.map((s) => (
            <ToolRow key={s.n} s={s} />
          ))}
        </div>
      )}
    </>
  );
}
