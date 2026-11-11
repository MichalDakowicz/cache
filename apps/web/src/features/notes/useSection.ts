import { useCallback, useState } from 'react';
import { toggleSection, type Section } from './sectionRules';

/** Which of Archive / Trash is open, and which one last was: it keeps showing while it closes. */
export function useSection() {
  const [state, setState] = useState<{ open: Section | null; last: Section }>({
    open: null,
    last: 'archive',
  });
  const toggle = useCallback(
    (clicked: Section) =>
      setState((s) => {
        const open = toggleSection(s.open, clicked);
        return { open, last: open ?? s.last };
      }),
    [],
  );
  return { section: state.open, shown: state.last, toggle };
}
