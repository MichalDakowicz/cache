import { inlineTokens, type InlineToken } from './mdInline';

const inner = (t: InlineToken) => t.children?.map(piece) ?? t.text;

function piece(t: InlineToken, key: number) {
  const at = t.at;
  switch (t.type) {
    case 'code':
      return (
        <code key={key} data-r={at}>
          {t.text}
        </code>
      );
    case 'bold':
      return (
        <strong key={key} data-r={at}>
          {inner(t)}
        </strong>
      );
    case 'italic':
      return (
        <em key={key} data-r={at}>
          {inner(t)}
        </em>
      );
    case 'strike':
      return (
        <s key={key} data-r={at}>
          {inner(t)}
        </s>
      );
    case 'wiki':
      return (
        <span key={key} className="wikilink" data-r={at} data-link={t.target}>
          {t.text}
        </span>
      );
    case 'link':
    case 'url':
      return (
        <span key={key} className="md-link" data-r={at}>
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
