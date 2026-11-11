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
  /**
   * Keeps the field open and asks for another try when it returns false; 'moved' keeps it open too
   * but leaves focus where the handler put it.
   */
  onSubmit: (text: string) => boolean | 'moved' | void | Promise<boolean | 'moved' | void>;
  onCancel: () => void;
  /** The text is not acceptable (a key that is not valid). */
  invalid?: boolean;
  /** Stay open after a successful submit (the add row). */
  keep?: boolean;
  /** Take focus on mount. */
  autoFocus?: boolean;
  /**
   * When focus leaves: a changed text is saved (a failed save leaves the field open with the text),
   * an unchanged one just closes. The add row is always there, so it stays.
   */
  cancelOnBlur?: boolean;
}

/** One mono line: Enter submits, Esc cancels, and leaving it saves a change or closes. */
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
  const submitting = useRef(false);

  useEffect(() => {
    if (!autoFocus) return;
    const el = input.current;
    el?.focus();
    el?.setSelectionRange(el.value.length, el.value.length);
  }, [autoFocus]);

  /** Not saved (false) keeps the field open and, when it was Enter, focused. */
  const submit = async (refocus: boolean) => {
    if (submitting.current) return;
    submitting.current = true;
    try {
      const result = await onSubmit(text);
      if (result === 'moved') return;
      if (result === false) {
        if (refocus) input.current?.focus();
        return;
      }
      if (keep) {
        setText('');
        input.current?.focus();
      } else settled.current = true;
    } finally {
      submitting.current = false;
    }
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      void submit(true);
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
        if (!cancelOnBlur || settled.current || submitting.current) return;
        // nothing typed, or a name left blank: nothing to save (an empty secret value is a value)
        if (text === value || (!secret && !text.trim())) onCancel();
        else void submit(false);
      }}
    />
  );
}
