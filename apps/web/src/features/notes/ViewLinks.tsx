import type { NotesView } from '@cache/core';

interface Props {
  view: NotesView;
  onView: (view: NotesView) => void;
}

/** Archive and Trash sit quietly below the notes; the pressed one leads back to the notes. */
export function ViewLinks({ view, onView }: Props) {
  const link = (target: 'archive' | 'trash', label: string) => (
    <button
      className="view-link"
      aria-pressed={view === target}
      onClick={() => onView(view === target ? 'notes' : target)}
    >
      {label}
    </button>
  );
  return (
    <nav className="view-links" aria-label="Archive and trash">
      {link('archive', 'Archive')}
      {link('trash', 'Trash')}
    </nav>
  );
}
