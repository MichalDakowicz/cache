import { forwardRef } from 'react';
import { FieldRow } from './FieldRow';
import { NO_SAVE } from './noSave';

interface Props {
  value: string;
  error: boolean;
  onChange: (value: string) => void;
  onBlur: () => void;
}

/** The edit form's one-time code: a setup key or an otpauth:// link, never type=password. */
export const TotpField = forwardRef<HTMLInputElement, Props>(function TotpField(
  { value, error, onChange, onBlur },
  ref,
) {
  return (
    <FieldRow label="One-time code">
      <div>
        <input
          ref={ref}
          className="input mono"
          aria-label="One-time code"
          aria-invalid={error}
          aria-describedby={error ? 'totp-error' : undefined}
          {...NO_SAVE}
          data-secret=""
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
        />
        {error && (
          <span id="totp-error" className="hint error">
            Not a valid key
          </span>
        )}
      </div>
    </FieldRow>
  );
});
