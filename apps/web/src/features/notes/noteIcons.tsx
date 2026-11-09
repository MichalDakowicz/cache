import { ICONS, type IconName } from '../../ui/icons';

/* The few icons the notes screen needs that the shared set lacks. Same grid, from the prototype. */
const LOCAL = {
  more: <path d="M6 12h.01M12 12h.01M18 12h.01" style={{ strokeWidth: 3 }} />,
  grid: (
    <>
      <rect x="4" y="4" width="7" height="7" rx="1.5" />
      <rect x="13" y="4" width="7" height="7" rx="1.5" />
      <rect x="4" y="13" width="7" height="7" rx="1.5" />
      <rect x="13" y="13" width="7" height="7" rx="1.5" />
    </>
  ),
  rows: <path d="M4 6.5h16M4 12h16M4 17.5h16" />,
};

export type NoteIconName = IconName | keyof typeof LOCAL;

export function NoteIcon({ name }: { name: NoteIconName }) {
  const paths = name in LOCAL ? LOCAL[name as keyof typeof LOCAL] : ICONS[name as IconName];
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      {paths}
    </svg>
  );
}
