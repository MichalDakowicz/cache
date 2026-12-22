import { forwardRef, useRef } from 'react';
import { Icon } from '../../ui/Icon';
import { FieldRow } from './FieldRow';
import { NO_SAVE } from './noSave';
import type { QrReason } from '@cache/core';

interface Props {
  value: string;
  error: boolean;
  /** Why a pasted or dropped screenshot gave no key; shown instead of the typing error. */
  qrError: QrReason | null;
  /** A file is being dragged over the form. */
  dropping: boolean;
  onChange: (value: string) => void;
  onBlur: () => void;
  /** An image chosen with the button. */
  onPick: (image: File) => void;
}

const QR_MESSAGE: Record<QrReason, string> = {
  none: 'No QR code found in this image.',
  'not-key': "This QR code isn't a setup key.",
};

/** The edit form's setup key: a key or an otpauth:// link, never type=password. */
export const TotpField = forwardRef<HTMLInputElement, Props>(function TotpField(
  { value, error, qrError, dropping, onChange, onBlur, onPick },
  ref,
) {
  const file = useRef<HTMLInputElement>(null);
  const message = qrError ? QR_MESSAGE[qrError] : error ? 'Not a valid key' : null;
  return (
    <FieldRow label="Setup key" hinted>
      <div>
        <div className="reveal one">
          <input
            ref={ref}
            className={dropping ? 'input mono drop' : 'input mono'}
            aria-label="Setup key"
            placeholder="Key or link from the site"
            aria-invalid={error}
            aria-describedby={message ? 'totp-error' : undefined}
            {...NO_SAVE}
            data-secret=""
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onBlur={onBlur}
          />
          <button
            className="icon-btn sm"
            type="button"
            title="Choose an image"
            aria-label="Choose an image"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => file.current?.click()}
          >
            <Icon name="image" />
          </button>
          <input
            ref={file}
            type="file"
            accept="image/*"
            hidden
            tabIndex={-1}
            onChange={(e) => {
              const image = e.target.files?.[0];
              e.target.value = '';
              if (image) onPick(image);
            }}
          />
        </div>
        <div aria-live="polite">
          {message && (
            <span id="totp-error" className="hint error">
              {message}
            </span>
          )}
        </div>
        {!message && !value.trim() && (
          <span className="hint faint">Or paste or drop a screenshot of the QR code.</span>
        )}
      </div>
    </FieldRow>
  );
});
