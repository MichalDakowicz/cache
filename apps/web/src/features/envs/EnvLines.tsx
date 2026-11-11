import type { EnvEntry } from '@cache/core';
import { EnvAddRow } from './EnvAddRow';
import { EnvLineRow } from './EnvLineRow';
import { MISSING_LABEL, type Mark } from './envMarkers';
import type { EnvActions } from './useEnvActions';
import type { EnvUi } from './useEnvUi';

interface Props {
  fileId: string;
  entries: EnvEntry[];
  marks: ReadonlyMap<string, Mark>;
  /** Keys a check found missing: greyed `KEY=` lines that start an add when clicked. */
  ghosts: string[];
  actions: EnvActions;
  ui: EnvUi;
}

export function EnvLines({ fileId, entries, marks, ghosts, actions, ui }: Props) {
  return (
    <div className="env-file">
      {entries.map((e) => {
        if (e.type === 'comment') {
          return (
            <div className="env-line comment" key={e.id}>
              {e.text}
            </div>
          );
        }
        if (e.type !== 'entry') return null;
        return (
          <EnvLineRow
            key={e.id}
            entry={e}
            revealed={ui.revealed.has(e.id)}
            editing={ui.editing?.id === e.id ? ui.editing.field : null}
            mark={marks.get(e.key)}
            actions={actions}
            onToggle={ui.toggleShow}
            onEdit={ui.edit}
            onStop={ui.stopEdit}
          />
        );
      })}
      {ghosts.map((key) => (
        <button
          className="env-line ghost"
          type="button"
          key={key}
          title={MISSING_LABEL}
          onClick={() => ui.seedAdd(key)}
        >
          <span className="k">{key}=</span>
        </button>
      ))}
      <EnvAddRow fileId={fileId} actions={actions} seed={ui.seed} />
    </div>
  );
}
