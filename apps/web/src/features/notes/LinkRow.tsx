import { webLinks } from '@cache/core';
import { useLinkTitle } from '../../lib/linkTitles';
import { NoteIcon } from './noteIcons';

const TYPING_WAIT = 800;

interface Props {
  url: string;
  /** The page title may be asked for; without it the row shows the host and nothing leaves the page. */
  ask: boolean;
  /** The address may still be being written, so its title is asked for after a pause. */
  typing?: boolean;
}

/** The link row of a note: the page title once known, the host until then. */
export function LinkRow({ url, ask, typing }: Props) {
  const host = webLinks.hostOf(url);
  const title = useLinkTitle(url, ask, typing ? TYPING_WAIT : 0);
  return (
    <a
      className="link-row"
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      title={host}
      onClick={(e) => e.stopPropagation()}
    >
      <NoteIcon name="link" />
      <span className="link-text">{title ?? host}</span>
    </a>
  );
}
