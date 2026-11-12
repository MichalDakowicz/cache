import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { AskMode } from '@cache/core';
import { Icon } from '../../ui/Icon';
import type { ChatSettings } from './chatSettings';
import { ModelChip } from './ModelChip';

interface Props {
  placeholder: string;
  mode: AskMode;
  onMode: (mode: AskMode) => void;
  settings: ChatSettings;
  onSettings: (next: ChatSettings) => void;
  offline: boolean;
  /** An answer is arriving in this chat: the next question waits. */
  busy?: boolean;
  /** The context line inside the box ("About …"), with its remove button. */
  context?: { label: string; onRemove: () => void } | undefined;
  autoFocus?: boolean;
  onSend: (text: string) => void;
  /** The follow-up box under a thread is a little shorter. */
  follow?: boolean;
}

const MODES: { id: AskMode; label: string }[] = [
  { id: 'ask', label: 'Ask' },
  { id: 'research', label: 'Research' },
  { id: 'find', label: 'Find' },
];

/** The box for a question: text, the Ask | Find segment, the model chip and Send. */
export function AskBox(p: Props) {
  const [text, setText] = useState('');
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (p.autoFocus) field.current?.focus();
  }, [p.autoFocus]);

  const send = () => {
    if (!text.trim() || p.busy) return;
    p.onSend(text);
    setText('');
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send();
    }
  };

  return (
    <div className="ask-box">
      {p.context && (
        <div className="ask-ctx">
          <span className="grow">{p.context.label}</span>
          <button className="icon-btn sm" title="Remove" onClick={p.context.onRemove}>
            <Icon name="close" />
          </button>
        </div>
      )}
      <textarea
        ref={field}
        value={text}
        placeholder={p.placeholder}
        maxLength={4000}
        className={p.follow ? 'follow' : undefined}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={onKeyDown}
      />
      <div className="ask-tools">
        <div className="seg">
          {MODES.map((m) => (
            <button key={m.id} aria-pressed={p.mode === m.id} onClick={() => p.onMode(m.id)}>
              {m.label}
            </button>
          ))}
        </div>
        <span className="grow" />
        <ModelChip value={p.settings} onChange={p.onSettings} offline={p.offline} />
        <button
          className="send"
          title="Send"
          disabled={!text.trim() || p.busy === true}
          onClick={send}
        >
          <Icon name="up" />
        </button>
      </div>
    </div>
  );
}
