import { useId } from 'react';

export function Mark() {
  const id = useId();
  const front = `${id}-front`;
  const note = `${id}-note`;
  const back = `${id}-back`;
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true">
      {/* Cut-outs are real holes, so the surface shows through. */}
      <defs>
        <mask id={front} maskUnits="userSpaceOnUse" x="0" y="0" width="64" height="64">
          <rect width="64" height="64" fill="#FFF" />
          <circle cx="32" cy="40.8" r="3" fill="#000" />
          <path d="M30.7 42.5L29.9 47.2H34.1L33.3 42.5Z" fill="#000" />
        </mask>
        <mask id={note} maskUnits="userSpaceOnUse" x="0" y="0" width="64" height="64">
          <rect width="64" height="64" fill="#FFF" />
          <rect x="21" y="18" width="14" height="3.5" rx="1.75" fill="#000" />
          <rect x="21" y="25" width="9" height="3.5" rx="1.75" fill="#000" />
          <rect
            x="12"
            y="33"
            width="40"
            height="19"
            rx="7"
            fill="#000"
            stroke="#000"
            strokeWidth="6"
          />
        </mask>
        <mask id={back} maskUnits="userSpaceOnUse" x="0" y="0" width="64" height="64">
          <rect width="64" height="64" fill="#FFF" />
          <rect x="16" y="12" width="24" height="30" rx="5" fill="#000" />
          <rect
            x="12"
            y="33"
            width="40"
            height="19"
            rx="7"
            fill="#000"
            stroke="#000"
            strokeWidth="6"
          />
        </mask>
      </defs>
      <rect
        x="29"
        y="8"
        width="19"
        height="27"
        rx="4.5"
        fill="currentColor"
        opacity="0.3"
        mask={`url(#${back})`}
      />
      <rect
        x="16"
        y="12"
        width="24"
        height="30"
        rx="5"
        fill="currentColor"
        mask={`url(#${note})`}
      />
      <rect
        x="12"
        y="33"
        width="40"
        height="19"
        rx="7"
        fill="currentColor"
        mask={`url(#${front})`}
      />
    </svg>
  );
}
