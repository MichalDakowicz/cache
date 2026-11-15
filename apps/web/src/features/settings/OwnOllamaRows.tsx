import { readOwnOllama, writeOwnOllama } from '@cache/core';
import { Switch } from '../../ui/Switch';
import { useOwnOllama } from '../ai/useOwnOllama';
import { AiSelect } from './AiSelect';
import { OwnAddressRow } from './OwnAddressRow';
import { OwnSearchRow } from './OwnSearchRow';
import { chatModelChoice, ownSub } from './ownText';
import { Row } from './Row';

/** Ollama on this computer: answers and meaning search while the server is away. */
export function OwnOllamaRows() {
  const view = useOwnOllama();
  const on = view.state !== 'off';
  const unreachable = view.state === 'unreachable';
  const { value: chatModel, names } = chatModelChoice(view, readOwnOllama().chatModel);

  return (
    <>
      <Row title="Ollama on this computer" hint={ownSub(on)}>
        <Switch
          label="Ollama on this computer"
          on={on}
          onToggle={() => writeOwnOllama({ on: !on })}
        />
      </Row>
      {on && (
        <>
          <OwnAddressRow view={view} />
          {view.checked && unreachable && (
            <p className="own-hint">
              Start Ollama with <span className="mono">OLLAMA_ORIGINS={location.origin}</span>
            </p>
          )}
          <Row title="Chat model" className="sub">
            <AiSelect
              label="Chat model"
              value={chatModel}
              options={names.map((n) => ({ value: n, label: n }))}
              disabled={unreachable}
              onChange={(next) => writeOwnOllama({ chatModel: next })}
            />
          </Row>
          <OwnSearchRow view={view} />
        </>
      )}
    </>
  );
}
