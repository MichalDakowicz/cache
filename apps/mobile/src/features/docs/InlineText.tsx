import { inlineTokens } from '@cache/core';
import { InlineTokens } from './InlineTokens';

interface Props {
  line: string;
  /** Where the text starts (after the block marker). */
  from: number;
  onLink: (title: string) => void;
}

/** One line's marks as nested text: bold, italic, strike, code, links, [[wiki links]] and tags. */
export function InlineText({ line, from, onLink }: Props) {
  return <InlineTokens tokens={inlineTokens(line, from)} onLink={onLink} />;
}
