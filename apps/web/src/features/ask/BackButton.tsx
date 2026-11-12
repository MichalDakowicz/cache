import { navigate } from '../../lib/nav';
import { Icon } from '../../ui/Icon';
import { askHash } from './askRoute';

/** Every question page has it; Escape does the same. */
export function BackButton() {
  return (
    <div className="doc-top">
      <button className="icon-btn sm" title="Back to Ask" onClick={() => navigate(askHash.empty())}>
        <Icon name="back" />
      </button>
    </div>
  );
}
