import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Icon } from '../../ui/Icon';
import { startPull, type PullView } from './usePull';

interface Props {
  view: PullView | null;
  offline: boolean;
}

/** "Pull another model…": a button, then a name field, then the progress of the pull. */
export function PullRow({ view, offline }: Props) {
  const [typing, setTyping] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const pulling = view?.t === 'pulling' ? view : null;

  useEffect(() => {
    if (typing) input.current?.focus();
  }, [typing]);

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    e.stopPropagation();
    const name = e.currentTarget.value.trim();
    if (e.key === 'Enter' && name) {
      setTyping(false);
      startPull(name);
    } else if (e.key === 'Escape') setTyping(false);
  };

  return (
    <>
      {pulling && (
        <div className="p-row pulling">
          <Icon name="download" />
          <span className="grow">{pulling.name}</span>
          <span className="s">Pulling · {pulling.pct}%</span>
          <span className="pull-bar">
            <i style={{ width: `${pulling.pct}%` }} />
          </span>
        </div>
      )}
      {view?.t === 'failed' ? (
        <div className="p-row" role="status">
          <Icon name="download" />
          <span className="grow error">Couldn't pull {view.name}</span>
        </div>
      ) : typing ? (
        <div className="p-row dim">
          <Icon name="download" />
          <input
            ref={input}
            className="bare-input mono"
            placeholder="Model name, e.g. llama3.2:3b"
            spellCheck={false}
            aria-label="Model name"
            data-keeps-esc=""
            onKeyDown={onKeyDown}
            onBlur={() => setTyping(false)}
          />
        </div>
      ) : (
        <button
          className="p-row dim"
          type="button"
          disabled={offline || !!pulling}
          onClick={() => setTyping(true)}
        >
          <Icon name="download" />
          <span className="grow">Pull another model…</span>
        </button>
      )}
    </>
  );
}
