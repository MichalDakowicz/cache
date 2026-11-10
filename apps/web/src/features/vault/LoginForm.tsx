import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Icon } from '../../ui/Icon';
import { extendSecrets } from '../lock/secretsSession';
import { FieldRow } from './FieldRow';
import { badgeLetter, titleFor, type LoginFields } from './vaultText';

interface Props {
  initial: LoginFields;
  /** "Changed 3 months ago" for a saved login; nothing for a new one. */
  meta?: string;
  onSave: (fields: LoginFields) => Promise<void>;
  onCancel: () => void;
}

/**
 * Secret fields are plain text inputs masked by CSS, never type=password: a browser offers to
 * save a password field, and these are not for the browser's keeper. The attributes ask the
 * common password managers to leave them alone too.
 */
const NO_SAVE = {
  autoComplete: 'off',
  spellCheck: false,
  autoCapitalize: 'off',
  'data-1p-ignore': true,
  'data-lpignore': 'true',
  'data-bwignore': true,
  'data-form-type': 'other',
} as const;

/**
 * The detail pane with its values turned into inputs. Esc cancels (the screen listens for it),
 * Ctrl Enter saves. The draft lives only in this component's state: never in storage.
 */
export function LoginForm({ initial, meta, onSave, onCancel }: Props) {
  const [fields, setFields] = useState(initial);
  const [shown, setShown] = useState(false);
  const title = useRef<HTMLInputElement>(null);
  const saving = useRef(false);

  useEffect(() => title.current?.focus(), []);

  // typing keeps the secrets window open, so it cannot run out in the middle of an edit
  const set = (key: keyof LoginFields) => (value: string) => {
    extendSecrets();
    setFields((f) => ({ ...f, [key]: value }));
  };

  const submit = async () => {
    if (saving.current) return;
    if (!titleFor(fields)) return title.current?.focus();
    saving.current = true;
    try {
      await onSave(fields);
    } finally {
      saving.current = false;
    }
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      void submit();
    }
  };

  const text = (key: keyof LoginFields, label: string) => (
    <input
      className="input"
      aria-label={label}
      autoComplete="off"
      spellCheck={false}
      value={fields[key]}
      onChange={(e) => set(key)(e.target.value)}
    />
  );

  return (
    <div onKeyDown={onKeyDown}>
      <div className="detail-head">
        <span className="mono-badge">{badgeLetter(titleFor(fields))}</span>
        <div className="grow">
          <input
            ref={title}
            className="input title-edit"
            aria-label="Title"
            autoComplete="off"
            value={fields.title}
            onChange={(e) => set('title')(e.target.value)}
          />
          {meta && <p className="page-meta">{meta}</p>}
        </div>
      </div>
      <div className="fields">
        <FieldRow label="Username">{text('username', 'Username')}</FieldRow>
        <FieldRow
          label="Password"
          acts={
            <button
              className="icon-btn sm"
              type="button"
              title={shown ? 'Hide' : 'Show'}
              onClick={() => setShown((s) => !s)}
            >
              <Icon name={shown ? 'eye-off' : 'eye'} />
            </button>
          }
        >
          <input
            className={shown ? 'input mono' : 'input mono hidden-text'}
            aria-label="Password"
            {...NO_SAVE}
            data-secret={shown ? '' : undefined}
            value={fields.password}
            onChange={(e) => set('password')(e.target.value)}
          />
        </FieldRow>
        <FieldRow label="Website">{text('url', 'Website')}</FieldRow>
        <FieldRow label="Notes" top>
          <textarea
            className="input"
            aria-label="Notes"
            {...NO_SAVE}
            value={fields.notes}
            onChange={(e) => set('notes')(e.target.value)}
          />
        </FieldRow>
      </div>
      <div className="form-actions">
        <button className="pill ghost" type="button" onClick={onCancel}>
          Cancel
        </button>
        <button className="pill primary" type="button" onClick={() => void submit()}>
          Save
        </button>
      </div>
    </div>
  );
}
