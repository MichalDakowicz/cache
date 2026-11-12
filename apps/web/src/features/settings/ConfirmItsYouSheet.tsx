import type { FormEvent } from 'react';
import { SheetFrame } from '../conflict/SheetFrame';
import { confirmFailureText } from './confirmText';
import { PasswordField } from './PasswordField';
import { useConfirmPassword } from './useConfirmPassword';

interface Props {
  closing: boolean;
  /** Cancel, Escape or the scrim. */
  onCancel: () => void;
  /** The password was right; whatever it guarded is saved here. */
  onConfirmed: () => Promise<void>;
}

/** A small sheet like Disconnect's: one password field, and the change waits for it. */
export function ConfirmItsYouSheet({ closing, onCancel, onConfirmed }: Props) {
  const c = useConfirmPassword(onConfirmed);
  const cancel = () => {
    if (!c.busy) onCancel();
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void c.submit();
  };

  return (
    <SheetFrame label="Confirm it's you" closing={closing} onDismiss={cancel}>
      <form className="pw-sheet" aria-busy={c.busy} onSubmit={submit}>
        <h2>Confirm it&apos;s you</h2>
        <PasswordField
          label="Password"
          autoComplete="current-password"
          value={c.password}
          onChange={c.type}
        >
          {c.failure && (
            <p className="hint error" role="alert">
              {confirmFailureText(c.failure)}
            </p>
          )}
        </PasswordField>
        <div className="sheet-foot">
          <span className="grow" />
          <button className="pill ghost" type="button" disabled={c.busy} onClick={cancel}>
            Cancel
          </button>
          <button className="pill primary" type="submit" disabled={c.busy}>
            Confirm
          </button>
        </div>
      </form>
    </SheetFrame>
  );
}
