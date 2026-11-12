import { Fragment, useMemo } from 'react';
import { parseAnswer, type Inline } from './answerMd';
import { type AnySource } from './sources';

interface Props {
  text: string;
  sources: AnySource[];
  caret: boolean;
  onCite: (source: AnySource) => void;
}

/** What hovering a badge says: a note's title, a page's title and host, or server.tool. */
const hover = (s: AnySource | undefined): string | undefined => {
  if (s?.kind === 'web') return `${s.title} · ${s.host}`;
  return s?.kind === 'tool' ? `${s.server}.${s.tool}` : s?.title;
};

function Inlines({
  items,
  sources,
  onCite,
}: {
  items: Inline[];
  sources: AnySource[];
  onCite: Props['onCite'];
}) {
  return (
    <>
      {items.map((it, i) => {
        if (it.k === 'strong')
          return (
            <strong key={i}>
              <Inlines items={it.items} sources={sources} onCite={onCite} />
            </strong>
          );
        if (it.k === 'code')
          return (
            <code key={i} className="mono">
              {it.s}
            </code>
          );
        if (it.k === 'text') return <Fragment key={i}>{it.s}</Fragment>;
        const source = sources.find((s) => s.n === it.n);
        return (
          <button
            key={i}
            className="cite"
            title={hover(source)}
            onClick={() => source && onCite(source)}
          >
            {it.n}
          </button>
        );
      })}
    </>
  );
}

/** The answer as React nodes: nothing the model wrote is ever parsed as HTML. */
export function Answer({ text, sources, caret, onCite }: Props) {
  const blocks = useMemo(
    () => parseAnswer(text, new Set(sources.map((s) => s.n))),
    [text, sources],
  );
  const lastP = blocks.length - 1;
  const mark = <span className="caret" />;
  return (
    <div className="answer">
      {blocks.map((b, i) => {
        const tail = caret && i === lastP ? mark : null;
        if (b.k === 'h') {
          return (
            <h2 key={i} className="draft-h">
              <Inlines items={b.inline} sources={sources} onCite={onCite} />
              {tail}
            </h2>
          );
        }
        if (b.k === 'p') {
          return (
            <p key={i}>
              <Inlines items={b.inline} sources={sources} onCite={onCite} />
              {tail}
            </p>
          );
        }
        const List = b.k;
        return (
          <List key={i}>
            {b.items.map((item, j) => (
              <li key={j}>
                <Inlines items={item} sources={sources} onCite={onCite} />
                {j === b.items.length - 1 ? tail : null}
              </li>
            ))}
          </List>
        );
      })}
      {caret && blocks.length === 0 && <p>{mark}</p>}
    </div>
  );
}
