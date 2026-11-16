import { Icon } from '../../ui/Icon';

/** Back to the list on a phone, where the list and the open item take turns. Hidden from 600 px up. */
export function PaneBack({ onClick }: { onClick: () => void }) {
  return (
    <button
      className="icon-btn sm pane-back"
      type="button"
      title="Back"
      aria-label="Back"
      onClick={onClick}
    >
      <Icon name="back" />
    </button>
  );
}
