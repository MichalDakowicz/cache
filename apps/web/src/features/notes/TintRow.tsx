import { useState } from 'react';
import { TINTS } from '@cache/core';
import type { Tint } from '@cache/core';

const LABELS: Record<Tint, string> = {
  sand: 'Sand',
  sage: 'Sage',
  slate: 'Slate',
  clay: 'Clay',
  mist: 'Mist',
};

/** Lives only inside a note's menu; it keeps the menu open so tints can be compared. */
export function TintRow({
  current,
  onPick,
}: {
  current: Tint | null;
  onPick: (t: Tint | null) => void;
}) {
  const [value, setValue] = useState(current);
  const pick = (t: Tint | null) => {
    setValue(t);
    onPick(t);
  };
  return (
    <div className="ctx-tints">
      <span>Tint</span>
      <div className="tints" role="radiogroup" aria-label="Tint">
        <button
          role="radio"
          title="None"
          data-tint-set=""
          aria-checked={value === null}
          onClick={() => pick(null)}
        />
        {TINTS.map((t) => (
          <button
            key={t}
            role="radio"
            title={LABELS[t]}
            data-tint-set={t}
            aria-checked={value === t}
            onClick={() => pick(t)}
          />
        ))}
      </div>
    </div>
  );
}
