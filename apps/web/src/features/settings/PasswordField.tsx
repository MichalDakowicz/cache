import { useId, useState, type ReactNode, type Ref } from 'react';
import { Icon } from '../../ui/Icon';

interface Props {
  label: string;
  value: string;
  autoComplete: 'current-password' | 'new-password' | 'off';
  placeholder?: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  inputRef?: Ref<HTMLInputElement>;
  /** The vault's dice: shown only on the field a generated password may fill. */
  dice?: (trigger: HTMLElement) => void;
  describedBy?: string;
  /** Hint, warning or error lines under the field. */
  children?: ReactNode;
}

/**
 * One password input of the Change password sheet, as drawn: the eye, and for the new password
 * the dice that opens the vault's generator. Unlike the vault's secret fields these keep a real
 * password input and the autocomplete the owner's own password manager looks for, since this is
 * the Cache password itself.
 */
export function PasswordField({
  label,
  value,
  autoComplete,
  placeholder,
  onChange,
  onBlur,
  inputRef,
  dice,
  describedBy,
  children,
}: Props) {
  const [shown, setShown] = useState(false);
  const id = useId();
  return (
    <div className="field">
      <label className="label" htmlFor={id}>
        {label}
      </label>
      <span className="pw-wrap">
        <input
          ref={inputRef}
          className="input"
          type={shown ? 'text' : 'password'}
          id={id}
          autoComplete={autoComplete}
          placeholder={placeholder}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          aria-describedby={describedBy}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
        />
        <span className="acts">
          {dice && (
            <button
              className="icon-btn sm"
              type="button"
              title="Generate a new one"
              aria-haspopup="dialog"
              data-vault-pop=""
              onMouseDown={(e) => e.preventDefault()}
              onClick={(e) => dice(e.currentTarget)}
            >
              <Icon name="dice" />
            </button>
          )}
          <button
            className="icon-btn sm"
            type="button"
            title={shown ? 'Hide' : 'Show'}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setShown((s) => !s)}
          >
            <Icon name={shown ? 'eye-off' : 'eye'} />
          </button>
        </span>
      </span>
      {children}
    </div>
  );
}
