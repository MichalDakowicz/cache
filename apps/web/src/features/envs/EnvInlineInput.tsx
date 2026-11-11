import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { extendSecrets } from '../lock/secretsSession';
import { NO_SAVE } from '../vault/noSave';

interface Props {
  label: string;
  value?: string;
  placeholder?: string;
  /** The text is a secret: it is marked so a copy of it is wiped, and typing keeps secrets open. */
  secret?: boolean;
  className?: string;
  /** Keeps the field open and asks for another try when it returns false. */
  onSubmit: (text: string) => boolean | void | Promise<boolean | void>;
  onCancel: () => void;
  /** The text is not acceptable (a key that is not valid). */
  invalid?: boolean;
  /** Stay open after a successful submit (the add row). */
  keep?: boolean;
  /** Take focus on mount. */
  autoFocus?: boolean;
  /** Cancel when focus leaves; the add row is always there, so it stays. */
  cancelOnBlur?: boolean;
}

/** One mono line: Enter submits, Esc cancels, and leaving it cancels too. */
export function EnvInlineInput({
  label,
  value = '',
  placeholder,
  secret,
  className = '',
  onSubmit,
  onCancel,
  invalid,
  keep,
  autoFocus = true,
  cancelOnBlur = true,
}: Props) {
  const [text, setText] = useState(value);
  const input = useRef<HTMLInputElement>(null);
  const settled = useRef(false);

  useEffect(() => {
    if (!autoFocus) return;
    const el = input.current;
    el?.focus();
    el?.setSelectionRange(el.value.length, el.value.length);
  }, [autoFocus]);

  const submit = async () => {
    const result = await onSubmit(text);
    if (result === false) return;
    if (keep) setText('');
    else settled.current = true;
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      void submit();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      settled.current = true;
      onCancel();
    }
  };

  return (
    <input
      ref={input}
      className={`input mono ${className}`.trim()}
      aria-label={label}
      aria-invalid={invalid || undefined}
      placeholder={placeholder}
      value={text}
      {...NO_SAVE}
      {...(secret && { 'data-secret': '' })}
      onChange={(e) => {
        setText(e.target.value);
        if (secret) extendSecrets();
      }}
      onKeyDown={onKeyDown}
      onBlur={() => {
        if (cancelOnBlur && !settled.current) onCancel();
      }}
    />
  );
}
