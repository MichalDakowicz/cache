import type { ScopeChoice } from '@cache/core';

interface Props {
  choice: ScopeChoice;
  onPick: (choice: ScopeChoice) => void;
  /** A folder is open: "This folder" is a choice. */
  inFolder?: boolean;
}

/** "This folder" (inside one) / "This workspace" / "All": where the palette and Ask look. */
export function ScopeSeg({ choice, onPick, inFolder = false }: Props) {
  return (
    <div
      className="seg sm"
      role="group"
      aria-label="Search in"
      data-scope-seg
      // a click must not take focus out of the palette's input
      onMouseDown={(e) => e.preventDefault()}
    >
      {inFolder && (
        <button type="button" aria-pressed={choice === 'folder'} onClick={() => onPick('folder')}>
          This folder
        </button>
      )}
      <button type="button" aria-pressed={choice === 'this'} onClick={() => onPick('this')}>
        This workspace
      </button>
      <button type="button" aria-pressed={choice === 'all'} onClick={() => onPick('all')}>
        All
      </button>
    </div>
  );
}
