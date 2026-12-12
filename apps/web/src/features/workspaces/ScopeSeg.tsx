import type { ScopeChoice } from '../../lib/searchScope';

interface Props {
  choice: ScopeChoice;
  onPick: (choice: ScopeChoice) => void;
}

/** "This workspace" / "All": where the palette and Ask look. */
export function ScopeSeg({ choice, onPick }: Props) {
  return (
    <div
      className="seg sm"
      role="group"
      aria-label="Search in"
      data-scope-seg
      // a click must not take focus out of the palette's input
      onMouseDown={(e) => e.preventDefault()}
    >
      <button type="button" aria-pressed={choice === 'this'} onClick={() => onPick('this')}>
        This workspace
      </button>
      <button type="button" aria-pressed={choice === 'all'} onClick={() => onPick('all')}>
        All
      </button>
    </div>
  );
}
