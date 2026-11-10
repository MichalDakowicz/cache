import type { OutlineItem } from '@cache/core';

interface Props {
  items: OutlineItem[];
  /** Index in `items` of the heading the caret is under. */
  current: number;
  onGo: (item: OutlineItem) => void;
}

export function Outline({ items, current, onGo }: Props) {
  return (
    <nav className="outline" aria-label="Outline">
      {items.length > 0 && <p className="label">Outline</p>}
      {items.map((item, i) => (
        <a
          key={`${item.line}`}
          href="#"
          className={`${item.level > 1 ? 'sub' : ''}${item.level > 2 ? ' deep' : ''}${i === current ? ' on' : ''}`}
          onClick={(e) => {
            e.preventDefault();
            onGo(item);
          }}
        >
          {item.text}
        </a>
      ))}
    </nav>
  );
}
