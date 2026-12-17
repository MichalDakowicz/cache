import { useId, useRef, useState, type FormEvent } from 'react';
import { SheetFrame } from '../conflict/SheetFrame';

/** The longest name the database takes. */
const MAX_NAME = 200;

interface Props {
  /** The name being renamed, or null for a new one. */
  renaming: string | null;
  /** A folder, not a workspace: its title and placeholder. */
  folder?: boolean;
  closing: boolean;
  onClose: () => void;
  onDone: (name: string) => void;
}

/** New workspace / Rename workspace: one field. An empty name is allowed and stays empty. */
export function WorkspaceSheet({ renaming, folder = false, closing, onClose, onDone }: Props) {
  const [name, setName] = useState(renaming ?? '');
  const id = useId();
  const noun = folder ? 'folder' : 'workspace';
  const title = `${renaming === null ? 'New' : 'Rename'} ${noun}`;
  // a second Enter while the sheet is still leaving must not create or rename twice
  const sent = useRef(false);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (sent.current || closing) return;
    sent.current = true;
    onClose();
    onDone(name);
  };

  return (
    <SheetFrame label={title} closing={closing} onDismiss={onClose}>
      <form className="pw-sheet" onSubmit={submit}>
        <h2>{title}</h2>
        <div className="field">
          <label className="label" htmlFor={id}>
            Name
          </label>
          <input
            className="input"
            id={id}
            placeholder={folder ? 'Maths' : 'Matro release'}
            aria-label="Name"
            autoComplete="off"
            maxLength={MAX_NAME}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        <div className="sheet-foot">
          <span className="grow" />
          <button className="pill ghost" type="button" onClick={onClose}>
            Cancel
          </button>
          <button className="pill primary" type="submit">
            {renaming === null ? 'Create' : 'Rename'}
          </button>
        </div>
      </form>
    </SheetFrame>
  );
}
