import { Fragment } from 'react';
import { Icon } from '../../ui/Icon';
import { EnvInlineInput } from './EnvInlineInput';
import { keysLabel, type ProjectGroup } from '@cache/core';
import type { Naming } from './useEnvUi';

interface Props {
  groups: ProjectGroup[];
  selectedId: string | null;
  loaded: boolean;
  query: string;
  naming: Naming | null;
  onQuery: (query: string) => void;
  onSelect: (id: string) => void;
  onNewProject: () => void;
  /** Enter on a name: true when it was taken. */
  onName: (naming: Naming, name: string) => Promise<boolean>;
  onCancelName: () => void;
}

export function EnvList(p: Props) {
  const { naming } = p;
  return (
    <div className="list" role="listbox" aria-label="Env files">
      <div className="list-search">
        <input
          className="input"
          placeholder="Find a key or project"
          aria-label="Find a key or project"
          autoComplete="off"
          spellCheck={false}
          value={p.query}
          onChange={(e) => p.onQuery(e.target.value)}
        />
      </div>
      {p.groups.map((g) => (
        <Fragment key={g.id}>
          <p className="label list-group" data-project={g.id}>
            {g.name}
          </p>
          {g.files.map((f) => (
            <button
              key={f.id}
              className="row"
              data-project={g.id}
              data-id={f.id}
              role="option"
              aria-selected={f.id === p.selectedId}
              onClick={() => p.onSelect(f.id)}
            >
              <span className="grow">
                <span className="t mono">{f.name}</span>
              </span>
              <span className="s">{keysLabel(f.keys)}</span>
            </button>
          ))}
          {naming?.kind === 'file' && naming.projectId === g.id && (
            <div className="name-row" data-project={g.id}>
              <EnvInlineInput
                label="File name"
                placeholder=".env.local"
                onSubmit={(name) => p.onName(naming, name)}
                onCancel={p.onCancelName}
              />
            </div>
          )}
        </Fragment>
      ))}
      {p.loaded && p.groups.length === 0 && naming?.kind !== 'project' && (
        <p className="hint">Nothing here.</p>
      )}
      {naming?.kind === 'project' ? (
        <div className="name-row">
          <EnvInlineInput
            label="Project name"
            placeholder="project name"
            value={naming.name}
            onSubmit={(name) => p.onName(naming, name)}
            onCancel={p.onCancelName}
          />
        </div>
      ) : (
        <button className="pill ghost new-login" type="button" onClick={p.onNewProject}>
          <Icon name="plus" />
          New project
        </button>
      )}
    </div>
  );
}
