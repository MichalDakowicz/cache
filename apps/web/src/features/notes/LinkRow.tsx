import { hostOf } from '../../lib/links';
import { useLinkTitle } from '../../lib/linkTitles';
import { NoteIcon } from './noteIcons';

/** The link row of a note: the page title once known, the host until then. */
const TYPING_WAIT = 800;

/** `typing`: the address may still be being written, so its title is asked for after a pause. */
export function LinkRow({ url, typing }: { url: string; typing?: boolean }) {
  const host = hostOf(url);
  const title = useLinkTitle(url, typing ? TYPING_WAIT : 0);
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
