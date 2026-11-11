import { ageLabel } from '../notes/noteText';
import { NoteIcon } from '../notes/noteIcons';
import type { TrashedLogin } from './trashedLogins';

interface Props {
  login: TrashedLogin;
  onMore: (login: TrashedLogin, button: HTMLElement) => void;
}

/** A login in the Trash: its name and age, in the same card as the notes around it. */
export function TrashedLoginCard({ login, onMore }: Props) {
  return (
    <article className="note" data-ctx="trashed-login" data-login-id={login.id} tabIndex={-1}>
      <div className="actions">
        <button
          className="icon-btn sm"
          title="More"
          onClick={(e) => {
            e.stopPropagation();
            onMore(login, e.currentTarget);
          }}
        >
          <NoteIcon name="more" />
        </button>
      </div>
      <h3>{login.title}</h3>
      <div className="meta">
        <span>{ageLabel(login.updatedAt)}</span>
      </div>
    </article>
  );
}
