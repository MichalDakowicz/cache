import { useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react';
import type { DeleteContents } from '@cache/core';
import { deleteSub, deleteTitle } from '../../lib/workspaceDelete';
import { SheetFrame } from '../conflict/SheetFrame';

interface Props {
  name: string;
  mainName: string;
  count: number;
  closing: boolean;
  onClose: () => void;
  onDelete: (contents: DeleteContents) => void;
}

/** Asked for a workspace that has notes or docs: they go to Main, or to the trash with it. */
export function WorkspaceDeleteSheet({ name, mainName, count, closing, onClose, onDelete }: Props) {
  const [contents, setContents] = useState<DeleteContents>('move');
  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    onClose();
    onDelete(contents);
  };
  // two radios: arrows flip the pick, Enter confirms
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      submit();
    } else if (e.key.startsWith('Arrow')) {
      e.preventDefault();
      const next = contents === 'move' ? 'trash' : 'move';
      setContents(next);
      e.currentTarget.querySelector<HTMLElement>(`[data-contents=${next}]`)?.focus();
    }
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
    <SheetFrame label="Delete workspace" closing={closing} onDismiss={onClose}>
      <form className="pw-sheet" onSubmit={submit}>
        <h2>{deleteTitle(name)}</h2>
        <p className="conflict-sub">{deleteSub(count)}</p>
        <div
          className="pop-list"
          role="radiogroup"
          aria-label="Its notes and docs"
          onKeyDown={onKeyDown}
        >
          {radio('move', <span className="grow">Move them to {mainName}</span>)}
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
            Delete workspace
          </button>
        </div>
      </form>
    </SheetFrame>
  );
}
