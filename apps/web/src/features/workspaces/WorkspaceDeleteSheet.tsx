import { useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react';
import type { DeleteContents } from '@cache/core';
import { SheetFrame } from '../conflict/SheetFrame';
import { contentsKey } from './contentsKey';

interface Props {
  /** "Delete workspace" / "Delete folder": the sheet's label and its button. */
  label: string;
  title: string;
  sub: string;
  /** The first answer: "Move them to Main" / "Move them up to School". */
  moveText: string;
  closing: boolean;
  onClose: () => void;
  onDelete: (contents: DeleteContents) => void;
}

/** Asked for a workspace or folder that has notes or docs: they move out, or go to the trash with it. */
export function WorkspaceDeleteSheet({
  label,
  title,
  sub,
  moveText,
  closing,
  onClose,
  onDelete,
}: Props) {
  const [contents, setContents] = useState<DeleteContents>('move');
  // a second Enter while the sheet is still leaving must not delete twice
  const sent = useRef(false);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (sent.current || closing) return;
    sent.current = true;
    onClose();
    onDelete(contents);
  };
  // two radios: arrows flip the pick, Enter and Space pick the focused one; only the button submits
  const onKeyDown = (e: KeyboardEvent) => {
    const focused = (e.target as HTMLElement).dataset.contents as DeleteContents | undefined;
    const next = contentsKey(e.key, contents, focused);
    if (next === null) return;
    e.preventDefault();
    setContents(next);
    e.currentTarget.querySelector<HTMLElement>(`[data-contents=${next}]`)?.focus();
  };
  const radio = (value: DeleteContents, children: ReactNode) => (
    <button
      type="button"
      className="p-row"
      role="radio"
      aria-checked={contents === value}
      data-contents={value}
      data-autofocus={contents === value ? '' : undefined}
      onClick={() => setContents(value)}
    >
      <span className="radio" />
      {children}
    </button>
  );

  return (
    <SheetFrame label={label} closing={closing} onDismiss={onClose}>
      <form className="pw-sheet" onSubmit={submit}>
        <h2>{title}</h2>
        <p className="conflict-sub">{sub}</p>
        <div
          className="pop-list"
          role="radiogroup"
          aria-label="Its notes and docs"
          onKeyDown={onKeyDown}
        >
          {radio('move', <span className="grow">{moveText}</span>)}
          {radio(
            'trash',
            <span className="grow">
              Delete them too <span className="s">30 days in the trash</span>
            </span>,
          )}
        </div>
        <div className="sheet-foot">
          <span className="grow" />
          <button className="pill ghost" type="button" onClick={onClose}>
            Cancel
          </button>
          <button className="pill primary" type="submit">
            {label}
          </button>
        </div>
      </form>
    </SheetFrame>
  );
}
