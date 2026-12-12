import { inlineTokens, type InlineToken } from '@cache/core';

const inner = (t: InlineToken) => t.children?.map(piece) ?? t.text;

function piece(t: InlineToken, key: number) {
  const at = t.at;
  // the raw columns where its delimiters start and end, so a selection that takes the token whole takes them too
  const edges = { 'data-o': t.open[0], 'data-c': t.close[1] };
  switch (t.type) {
    case 'code':
      return (
        <code key={key} data-r={at} {...edges}>
          {t.text}
        </code>
      );
    case 'bold':
      return (
        <strong key={key} data-r={at} {...edges}>
          {inner(t)}
        </strong>
      );
    case 'italic':
      return (
        <em key={key} data-r={at} {...edges}>
          {inner(t)}
        </em>
      );
    case 'strike':
      return (
        <s key={key} data-r={at} {...edges}>
          {inner(t)}
        </s>
      );
    case 'wiki':
      return (
        <span key={key} className="wikilink" data-r={at} {...edges} data-link={t.target}>
          {t.text}
        </span>
      );
    case 'link':
    case 'url':
      return (
        <span key={key} className="md-link" data-r={at} {...edges}>
          {t.text}
        </span>
      );
    case 'tag':
      return (
        <span key={key} className="md-tag" data-r={at}>
          {t.text}
        </span>
      );
    default:
      return (
        <span key={key} data-r={at}>
          {t.text}
        </span>
      );
  }
}

/** One line of markdown shown as it reads: no delimiters, each piece knows where it sits in the line. */
export function InlineText({ text, from }: { text: string; from: number }) {
  return <>{inlineTokens(text, from).map(piece)}</>;
}
