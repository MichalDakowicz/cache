import type { LinkTarget } from '@cache/core';

interface Props {
  label: string;
  items: LinkTarget[];
  onOpen: (target: LinkTarget) => void;
}

export function DocSideGroup({ label, items, onOpen }: Props) {
  if (!items.length) return null;
  return (
    <div>
      <p className="label">{label}</p>
      {items.map((t) => (
        <a
          key={`${t.kind}${t.id}`}
          href="#"
          onClick={(e) => {
            e.preventDefault();
            onOpen(t);
          }}
        >
          {t.title}
        </a>
      ))}
    </div>
  );
}
