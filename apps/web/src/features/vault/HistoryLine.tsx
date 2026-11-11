import { useState } from 'react';
import { Icon } from '../../ui/Icon';
import { copyPasswordValue } from './copyPasswordValue';
import { lineLabel, type HistoryRow } from './historyRows';

/** Dots that say "a password" without saying how long it is. */
const MASK = '••••••••••••••••';

/** One old password: masked until shown, with when it was replaced. */
export function HistoryLine({ row }: { row: HistoryRow }) {
  const [shown, setShown] = useState(false);
  return (
    <div className="pop-set hist-line">
      <span className="grow">
        {shown ? (
          <span className="mono hist-v" data-secret="">
            {row.password}
          </span>
        ) : (
          <span className="mono hist-v masked">{MASK}</span>
        )}
        <span className="s hist-when">{row.when}</span>
      </span>
      <button
        className="icon-btn sm"
        type="button"
        title={shown ? 'Hide' : 'Show'}
        aria-label={lineLabel(shown ? 'Hide' : 'Show', row.when)}
        onClick={() => setShown((s) => !s)}
      >
        <Icon name={shown ? 'eye-off' : 'eye'} />
      </button>
      <button
        className="icon-btn sm"
        type="button"
        title="Copy"
        aria-label={lineLabel('Copy', row.when)}
        onClick={() => void copyPasswordValue(row.password)}
      >
        <Icon name="copy" />
      </button>
    </div>
  );
}
