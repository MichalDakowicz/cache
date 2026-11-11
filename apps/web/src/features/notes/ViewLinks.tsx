import { useRef, type ReactNode } from 'react';
import type { Section } from './sectionRules';
import { useSectionReveal } from './useSectionReveal';

interface Props {
  /** The open section; null while both are folded away. */
  section: Section | null;
  onToggle: (section: Section) => void;
  /** The open section's items are in, so the page can scroll to it. */
  ready: boolean;
  children: ReactNode;
}

/** Archive on the left, Trash on the right, below a hairline; the pressed one opens under them. */
export function ViewLinks({ section, onToggle, ready, children }: Props) {
  const row = useRef<HTMLElement>(null);
  useSectionReveal(section, ready, row);
  const link = (target: Section, label: string) => (
    <button
      className="view-link"
      aria-pressed={section === target}
      aria-expanded={section === target}
      aria-controls="view-section"
      onClick={() => onToggle(target)}
    >
      {label}
    </button>
  );
  return (
    <>
      <hr className="view-rule" />
      <nav className="view-links" aria-label="Archive and trash" ref={row}>
        {link('archive', 'Archive')}
        {link('trash', 'Trash')}
      </nav>
      <div id="view-section" className="view-open" data-open={section !== null}>
        <div className="view-open-inner">{children}</div>
      </div>
    </>
  );
}
