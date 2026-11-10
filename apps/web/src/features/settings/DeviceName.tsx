import { useRef, useState } from 'react';

export const NAME_MAX = 40;

interface Props {
  name: string;
  onRename: (name: string) => void;
}

export function DeviceName({ name, onRename }: Props) {
  const [editing, setEditing] = useState(false);
  const settled = useRef(false);

  const finish = (value: string | null) => {
    if (settled.current) return;
    settled.current = true;
    setEditing(false);
    const next = value?.trim().slice(0, NAME_MAX);
    if (next && next !== name) onRename(next);
  };

  if (!editing) {
    return (
      <button
        type="button"
        className="set-name"
        onClick={() => {
          settled.current = false;
          setEditing(true);
        }}
      >
        {name}
      </button>
    );
  }
  return (
    <input
      className="set-name-input"
      defaultValue={name}
      maxLength={NAME_MAX}
      aria-label="Device name"
      autoFocus
      onFocus={(e) => e.currentTarget.select()}
      onBlur={(e) => finish(e.currentTarget.value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') finish(e.currentTarget.value);
        if (e.key === 'Escape') finish(null);
      }}
    />
  );
}
