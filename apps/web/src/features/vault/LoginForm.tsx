import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Icon } from '../../ui/Icon';
import { extendSecrets } from '../lock/secretsSession';
import { FieldRow } from './FieldRow';
import { dropDraftGenerator, toggleDraftGenerator } from './vaultPopActions';
import { badgeLetter, titleFor, type LoginFields } from './vaultText';

interface Props {
  initial: LoginFields;
  /** "Changed 3 months ago" for a saved login; nothing for a new one. */
  meta?: string;
  onSave: (fields: LoginFields) => Promise<void>;
  onCancel: () => void;
}

/**
 * Where the browser can mask a text input with CSS the password field stays type=text: a
 * browser offers to save a password field, and this one is not for the browser's keeper. Where
 * it cannot (Firefox), a real password input is the only way not to show the value, with
 * new-password so nothing is offered to fill it. The attributes ask the common password
 * managers to leave both alone.
 */
const CSS_MASK =
  typeof CSS !== 'undefined' && typeof CSS.supports === 'function'
    ? CSS.supports('-webkit-text-security', 'disc')
    : false;

const NO_SAVE = {
  autoComplete: 'off',
  spellCheck: false,
  autoCapitalize: 'off',
  autoCorrect: 'off',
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
  // a generator open for this draft has nothing to fill once the form is gone
  useEffect(() => dropDraftGenerator, []);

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
        <FieldRow label="Password">
          <div className="reveal">
            <input
              type={CSS_MASK || shown ? 'text' : 'password'}
              className={CSS_MASK && !shown ? 'input mono hidden-text' : 'input mono'}
              aria-label="Password"
              {...NO_SAVE}
              autoComplete={CSS_MASK ? 'off' : 'new-password'}
              data-secret=""
              value={fields.password}
              onChange={(e) => set('password')(e.target.value)}
            />
            <button
              className="icon-btn sm dice"
              type="button"
              title="Generate a new one"
              aria-haspopup="dialog"
              data-vault-pop=""
              onMouseDown={(e) => e.preventDefault()}
              onClick={(e) => toggleDraftGenerator(set('password'), e.currentTarget)}
            >
              <Icon name="dice" />
            </button>
            <button
              className="icon-btn sm"
              type="button"
              title={shown ? 'Hide' : 'Show'}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setShown((s) => !s)}
            >
              <Icon name={shown ? 'eye-off' : 'eye'} />
            </button>
          </div>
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
