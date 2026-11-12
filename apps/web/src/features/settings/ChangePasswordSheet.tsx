import { useRef, type FormEvent } from 'react';
import { Icon } from '../../ui/Icon';
import { SheetFrame } from '../conflict/SheetFrame';
import { toggleDraftGenerator } from '../vault/vaultPopActions';
import { MISMATCH_TEXT, WEAK_TEXT, WRONG_TEXT, differs, isWeak } from './passwordChangeFlow';
import { PasswordField } from './PasswordField';
import { PasswordGenerator } from './PasswordGenerator';
import { usePasswordChange } from './usePasswordChange';

interface Props {
  closing: boolean;
  onClose: () => void;
}

export function ChangePasswordSheet({ closing, onClose }: Props) {
  const p = usePasswordChange(onClose);
  const nextInput = useRef<HTMLInputElement>(null);
  const cancel = () => {
    if (!p.busy) onClose();
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void p.submit();
  };
  const mismatch = p.checked && differs(p.next, p.again);

  return (
    <SheetFrame label="Change password" closing={closing} onDismiss={cancel}>
      <form className="pw-sheet" aria-busy={p.busy} onSubmit={submit}>
        <h2>Change password</h2>
        <PasswordField
          label="Current password"
          autoComplete="current-password"
          value={p.current}
          onChange={p.typeCurrent}
        >
          {p.failure === 'wrong-password' && (
            <p className="hint error" role="alert">
              {WRONG_TEXT}
            </p>
          )}
        </PasswordField>
        <PasswordField
          label="New password"
          autoComplete="new-password"
          value={p.next}
          onChange={p.setNext}
          inputRef={nextInput}
          describedBy="pw-weak"
          dice={(trigger) => toggleDraftGenerator(p.setNext, trigger, () => nextInput.current)}
        >
          {isWeak(p.next) && (
            <p className="warn-line" id="pw-weak">
              <Icon name="warn" />
              {WEAK_TEXT}
            </p>
          )}
        </PasswordField>
        <PasswordField
          label="New password again"
          autoComplete="new-password"
          value={p.again}
          onChange={p.setAgain}
          onBlur={p.leaveAgain}
          describedBy="pw-match"
        >
          {mismatch && (
            <p className="hint error" id="pw-match" role="alert">
              {MISMATCH_TEXT}
            </p>
          )}
        </PasswordField>
        <div className="sheet-foot">
          <span className="grow" />
          <button className="pill ghost" type="button" disabled={p.busy} onClick={cancel}>
            Cancel
          </button>
          <button className="pill primary" type="submit" disabled={p.busy}>
            Change
          </button>
        </div>
      </form>
      <PasswordGenerator />
    </SheetFrame>
  );
}
