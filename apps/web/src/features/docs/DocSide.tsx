import type { LinkTarget } from '@cache/core';

interface Props {
  linked: LinkTarget[];
  mentioned: LinkTarget[];
  onOpen: (target: LinkTarget) => void;
}

function Group({
  label,
  items,
  onOpen,
}: {
  label: string;
  items: LinkTarget[];
  onOpen: Props['onOpen'];
}) {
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

export function DocSide({ linked, mentioned, onOpen }: Props) {
  return (
    <aside className="doc-side">
      <Group label="Linked here" items={linked} onOpen={onOpen} />
      <Group label="Mentioned in" items={mentioned} onOpen={onOpen} />
    </aside>
  );
}
