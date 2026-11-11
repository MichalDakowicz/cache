import { memo, useState } from 'react';
import { Icon } from '../../ui/Icon';
import { EnvInlineInput } from './EnvInlineInput';
import { MARK_LABEL, type Mark } from './envMarkers';
import { shownValue } from './envText';
import type { EnvActions } from './useEnvActions';
import type { EditField } from './useEnvUi';
import { isMasked, type DotenvEntry } from '@cache/core';

export type EnvLineEntry = DotenvEntry & { id: string };

interface Props {
  entry: EnvLineEntry;
  revealed: boolean;
  /** Which part of this line is being typed in, if any. */
  editing: EditField | null;
  mark: Mark | undefined;
  actions: EnvActions;
  onToggle: (id: string) => void;
  onEdit: (id: string, field: EditField) => void;
  onStop: () => void;
}

/** A key line. The value is a button: clicking it edits in place. */
export const EnvLineRow = memo(function EnvLineRow(p: Props) {
  const { entry, editing } = p;
  const { id } = entry;
  const masked = isMasked(entry);
  const shown = shownValue(entry, p.revealed);
  const [badKey, setBadKey] = useState(false);

  const rename = async (key: string): Promise<boolean> => {
    const result = await p.actions.renameKey(id, key.trim());
    // not saved (or the name is taken): the field stays open with what was typed
    if (result.kind !== 'ok') {
      setBadKey(result.kind !== 'failed');
      return false;
    }
    setBadKey(false);
    p.onStop();
    return true;
  };

  const save = async (value: string): Promise<boolean> => {
    const ok = await p.actions.setValue(id, value);
    if (ok) p.onStop();
    return ok;
  };

  return (
    <div className="env-line" data-ctx="env" data-id={id} tabIndex={0}>
      <span className="k">
        {p.mark && (
          <span
            className="mark"
            data-kind={p.mark}
            role="img"
            title={MARK_LABEL[p.mark]}
            aria-label={MARK_LABEL[p.mark]}
          />
        )}
        {editing === 'key' ? (
          <EnvInlineInput
            label="Key"
            value={entry.key}
            invalid={badKey}
            onSubmit={rename}
            onCancel={() => {
              setBadKey(false);
              p.onStop();
            }}
          />
        ) : (
          entry.key
        )}
      </span>
      {editing === 'value' ? (
        <EnvInlineInput
          label={`${entry.key} value`}
          value={entry.value}
          secret
          onSubmit={save}
          onCancel={p.onStop}
        />
      ) : (
        <button
          className={`v${shown.masked ? ' masked' : ''}`}
          type="button"
          aria-label={`Edit ${entry.key}`}
          {...(!shown.masked && entry.value && masked && { 'data-secret': '' })}
          onClick={() => p.onEdit(id, 'value')}
        >
          {shown.text}
        </button>
      )}
      <span className="acts">
        {masked && entry.value && (
          <button
            className="icon-btn sm"
            type="button"
            title={p.revealed ? 'Hide' : 'Show'}
            onClick={() => p.onToggle(id)}
          >
            <Icon name={p.revealed ? 'eye-off' : 'eye'} />
          </button>
        )}
        {entry.value && (
          <button
            className="icon-btn sm"
            type="button"
            title="Copy value"
            onClick={() => p.actions.copyValue(id, 'button')}
          >
            <Icon name="copy" />
          </button>
        )}
      </span>
    </div>
  );
});
