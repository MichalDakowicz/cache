import { useState } from 'react';
import { Icon } from '../../ui/Icon';

/** The model's reasoning, folded under "Thought for 12 s". Never saved. */
export function ThinkFold({ text, seconds }: { text: string; seconds: number }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="think-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Icon name="chevron" />
        Thought for {seconds} s
      </button>
      {open && (
        <div className="think">
          {text.split(/\n{2,}/).map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </div>
      )}
    </>
  );
}
