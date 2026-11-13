import { useEffect, useRef, type KeyboardEvent } from 'react';
import { navigate } from '../../lib/nav';
import { item, registerContextMenu } from '../../ui/menuStore';
import { shortAge } from '../search/age';
import { askHash } from './askRoute';
import { useRecent } from './useRecent';

function RenameInput({ title, onDone }: { title: string; onDone: (v: string | null) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const cancelled = useRef(false);
  useEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, []);
  const onKeyDown = (e: KeyboardEvent) => {
    e.stopPropagation();
    if (e.key === 'Enter') input.current?.blur();
    else if (e.key === 'Escape') {
      cancelled.current = true;
      input.current?.blur();
    }
  };
  return (
    <input
      ref={input}
      className="bare-input t"
      aria-label="Chat name"
      defaultValue={title}
      onKeyDown={onKeyDown}
      onBlur={(e) => onDone(cancelled.current ? null : e.target.value)}
    />
  );
}

/** The five newest chats under the empty Ask. */
export function RecentList() {
  const { chats, kept, editing, startEditing, rename, remove } = useRecent();

  useEffect(
    () =>
      registerContextMenu('ask-chat', (el) => {
        const id = el.dataset.chatId ?? '';
        const chat = chats.find((c) => c.id === id);
        if (!chat) return [];
        return [
          { kind: 'head', text: chat.title },
          item('edit', 'Rename', 'F2', () => startEditing(id)),
          { kind: 'separator' },
          item('trash', 'Delete', 'Del', () => remove(id), true),
        ];
      }),
    [chats, startEditing, remove],
  );

  if (!chats.length && !kept.length) return null;
  const onKeyDown = (e: KeyboardEvent, id: string) => {
    if (e.key === 'F2') startEditing(id);
    else if (e.key === 'Delete') remove(id);
  };

  return (
    <div className="sources recent">
      <p className="label">Recent</p>
      {kept.map((k) => (
        <div
          key={k.id}
          className="ask-row"
          role="button"
          tabIndex={0}
          onClick={() => navigate(askHash.kept(k.id))}
          onKeyDown={(e) => e.key === 'Enter' && navigate(askHash.kept(k.id))}
        >
          <span className="grow">
            <span className="t">{k.q}</span>
            <span className="status off">Needs your server</span>
          </span>
          <span className="s">{shortAge(k.createdAt)}</span>
        </div>
      ))}
      {chats.map((c) => (
        <div
          key={c.id}
          className="ask-row"
          role="button"
          tabIndex={0}
          data-ctx="ask-chat"
          data-chat-id={c.id}
          onClick={() => editing !== c.id && navigate(askHash.chat(c.id))}
          onKeyDown={(e) => {
            if (e.target !== e.currentTarget) return;
            if (e.key === 'Enter') navigate(askHash.chat(c.id));
            else onKeyDown(e, c.id);
          }}
        >
          <span className="grow">
            {editing === c.id ? (
              <RenameInput
                title={c.title}
                onDone={(v) => (v === null ? startEditing(null) : rename(c.id, v))}
              />
            ) : (
              <span className="t">{c.title}</span>
            )}
            <span className={c.waiting ? 's faint' : 's'}>
              {c.waiting ? 'Waiting for your OK' : c.firstAnswerLine}
            </span>
          </span>
          <span className="s">{shortAge(c.updatedAt)}</span>
        </div>
      ))}
    </div>
  );
}
