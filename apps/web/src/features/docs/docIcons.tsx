import { ICONS, type IconName } from '../../ui/icons';

/* The icons the doc screen needs that the shared set lacks. Same grid, from the prototype. */
const LOCAL = {
  back: <path d="m15 6-6 6 6 6" />,
  rows: <path d="M4 6.5h16M4 12h16M4 17.5h16" />,
  more: <path d="M6 12h.01M12 12h.01M18 12h.01" style={{ strokeWidth: 3 }} />,
  focus: (
    <path d="M4 9V6a2 2 0 0 1 2-2h3M15 4h3a2 2 0 0 1 2 2v3M20 15v3a2 2 0 0 1-2 2h-3M9 20H6a2 2 0 0 1-2-2v-3" />
  ),
};

export type DocIconName = IconName | keyof typeof LOCAL;

export function DocIcon({ name }: { name: DocIconName }) {
  const paths = name in LOCAL ? LOCAL[name as keyof typeof LOCAL] : ICONS[name as IconName];
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      {paths}
    </svg>
  );
}
