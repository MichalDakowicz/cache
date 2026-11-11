import { useState } from 'react';
import { Icon } from '../../ui/Icon';
import { EnvInlineInput } from './EnvInlineInput';
import { parseKeyValue } from './envText';
import type { EnvActions } from './useEnvActions';

interface Props {
  fileId: string;
  actions: EnvActions;
  /** A missing key picked from the checks: the row starts as `KEY=` with the caret after it. */
  seed: { key: string; n: number } | null;
}

/** The `KEY=value` row: typing a pair and pressing Enter adds the key. */
export function EnvAddRow({ fileId, actions, seed }: Props) {
  const [invalid, setInvalid] = useState(false);

  const add = async (text: string): Promise<boolean> => {
    const pair = parseKeyValue(text);
    setInvalid(!pair);
    if (!pair) return false;
    const result = await actions.addKey(fileId, pair.key, pair.value);
    if (result.kind === 'duplicate') {
      // already there: show that line instead of adding a second
      document.querySelector<HTMLElement>(`.env-line[data-id="${result.id}"]`)?.focus();
      return false;
    }
    return result.kind === 'ok';
  };

  return (
    <div className="env-add">
      <Icon name="plus" />
      <EnvInlineInput
        key={seed?.n ?? 0}
        label="KEY=value"
        placeholder="KEY=value"
        value={seed ? `${seed.key}=` : ''}
        secret
        keep
        autoFocus={seed !== null}
        cancelOnBlur={false}
        invalid={invalid}
        className="env-add-input"
        onSubmit={add}
        onCancel={() => setInvalid(false)}
      />
    </div>
  );
}
