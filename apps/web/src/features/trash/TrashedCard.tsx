import { ageLabel, type TrashedLogin } from '@cache/core';
import { NoteIcon } from '../notes/noteIcons';

interface Props {
  item: TrashedLogin;
  /** which right-click menu is this card's */
  ctx: string;
  onMore: (id: string, button: HTMLElement) => void;
}

/** A login, env file or env project in the Trash: name and age, in the same card as the notes. */
export function TrashedCard({ item, ctx, onMore }: Props) {
  return (
    <article className="note" data-ctx={ctx} data-id={item.id} tabIndex={-1}>
      <div className="actions">
        <button
          className="icon-btn sm"
          title="More"
          onClick={(e) => {
            e.stopPropagation();
            onMore(item.id, e.currentTarget);
          }}
        >
          <NoteIcon name="more" />
        </button>
      </div>
      <h3>{item.title}</h3>
      <div className="meta">
        <span>{ageLabel(item.updatedAt)}</span>
      </div>
    </article>
  );
}
