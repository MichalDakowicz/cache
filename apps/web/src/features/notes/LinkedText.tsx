import { webLinks } from '@cache/core';
import { splitWikilinks } from './wikiText';

interface Props {
  text: string;
  /** Opens a [[wikilink]]; without it only web links are made. */
  onWiki?: (title: string) => void;
}

/** Card text with [[wikilinks]] and web links made clickable; a click never opens the note itself. */
export function LinkedText({ text, onWiki }: Props) {
  const pieces = onWiki ? splitWikilinks(text) : [{ text }];
  return (
    <>
      {pieces.map((piece, i) => {
        if ('link' in piece && piece.link !== undefined) {
          return (
            <span
              key={i}
              className="wikilink"
              onClick={(e) => {
                e.stopPropagation();
                onWiki?.(piece.link ?? '');
              }}
            >
              {piece.text}
            </span>
          );
        }
        return webLinks.splitLinks(piece.text).map((part, j) =>
          part.url ? (
            <a
              key={`${i}-${j}`}
              className="weblink"
              href={part.url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
            >
              {part.text}
            </a>
          ) : (
            part.text
          ),
        );
      })}
    </>
  );
}
