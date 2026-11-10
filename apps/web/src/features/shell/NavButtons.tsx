import { goBack, goForward, useHistoryButtons } from '../../lib/nav';
import { Icon } from '../../ui/Icon';

/** Back and Forward through the notes and docs opened this session. Quiet when there is nowhere to go. */
export function NavButtons() {
  const { canBack, canForward } = useHistoryButtons();
  return (
    <div className="nav-arrows">
      <button
        className="icon-btn"
        title="Back"
        aria-label="Back"
        disabled={!canBack}
        onClick={goBack}
      >
        <Icon name="back" />
      </button>
      <button
        className="icon-btn"
        title="Forward"
        aria-label="Forward"
        disabled={!canForward}
        onClick={goForward}
      >
        <Icon name="forward" />
      </button>
    </div>
  );
}
