import { backlinksTo } from '@cache/core';
import type { Note } from '@cache/core';

interface Props {
  note: Note;
  notes: Note[];
  onOpen: (note: Note) => void;
}

/** Notes that mention this one by [[title]]; nothing at all when there are none. */
export function Backlinks({ note, notes, onOpen }: Props) {
  const from = backlinksTo(notes, note);
  if (!from.length) return null;
  return (
    <div className="backlinks">
      <p className="label">Mentioned in</p>
      {from.map((n) => (
        <a
          key={n.id}
          href="#"
          onClick={(e) => {
            e.preventDefault();
            onOpen(n);
          }}
        >
          {n.title}
        </a>
      ))}
    </div>
  );
}
