import { Icon } from '../../ui/Icon';
import { FieldRow } from './FieldRow';
import { groupCode, ringOffset } from '@cache/core';
import { useOneTimeCode } from './useOneTimeCode';

interface Props {
  totp: string;
  onCopy: () => void;
}

/** The detail's one-time code: grouped digits, a ring draining with the seconds left. */
export function OneTimeRow({ totp, onCopy }: Props) {
  const { view, wrapped } = useOneTimeCode(totp);
  return (
    <FieldRow
      label="One-time code"
      acts={
        view && (
          <button className="icon-btn sm" type="button" title="Copy" onClick={onCopy}>
            <Icon name="copy" />
          </button>
        )
      }
    >
      <span className="v mono otp">
        {view && (
          <>
            <span data-secret="">{groupCode(view.code)}</span>
            <svg className="ring" viewBox="0 0 20 20" aria-hidden="true">
              <circle className="track" cx="10" cy="10" r="8" />
              <circle
                className={wrapped ? 'left wrapped' : 'left'}
                cx="10"
                cy="10"
                r="8"
                style={{ strokeDashoffset: ringOffset(view.left, view.period) }}
              />
            </svg>
            <span className="dim otp-left">{view.left} s</span>
          </>
        )}
      </span>
    </FieldRow>
  );
}
