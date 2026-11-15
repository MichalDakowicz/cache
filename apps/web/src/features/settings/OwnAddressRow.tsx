import { useEffect, useState } from 'react';
import { validOwnUrl, writeOwnOllama } from '@cache/core';
import type { OwnView } from '../ai/ownStatus';
import { ollamaLabel } from './aiText';
import { Row } from './Row';

/** The address of this computer's Ollama; a value that is not this computer is not kept. */
export function OwnAddressRow({ view }: { view: OwnView }) {
  const [draft, setDraft] = useState(view.url);
  useEffect(() => setDraft(view.url), [view.url]);

  const commit = () => {
    const url = validOwnUrl(draft);
    if (url) writeOwnOllama({ url });
    setDraft(url ?? view.url);
  };

  return (
    <Row title="Address" className="sub">
      <input
        className="input mono addr"
        aria-label="Address"
        spellCheck={false}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Enter') e.currentTarget.blur();
        }}
      />
      {view.checked && (
        <span className={view.state === 'unreachable' ? 'status off' : 'status'}>
          {ollamaLabel(view.state !== 'unreachable')}
        </span>
      )}
    </Row>
  );
}
