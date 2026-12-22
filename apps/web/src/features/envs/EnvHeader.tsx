import type { MouseEvent } from 'react';
import { Icon } from '../../ui/Icon';
import { PaneBack } from '../vault/PaneBack';
import { EnvInlineInput } from './EnvInlineInput';
import { metaText } from '@cache/core';
import { differLabel } from './envMarkers';
import type { EnvActions } from './useEnvActions';

interface Props {
  fileId: string;
  fileName: string;
  projectId: string;
  projectName: string;
  keys: number;
  changedAt: string;
  /** How many keys differ from the project's .env; null when there is nothing to compare with. */
  differ: number | null;
  /** Which name is being renamed in place. */
  renaming: 'file' | 'project' | null;
  actions: EnvActions;
  onRenamed: () => void;
  onDiffer: () => void;
  onMore: (e: MouseEvent<HTMLButtonElement>) => void;
  onBack: () => void;
}

export function EnvHeader(p: Props) {
  /** A rename that did nothing (an empty name, the server said no) leaves the field open. */
  const done = (work: Promise<boolean>) =>
    work.then((ok) => {
      if (ok) p.onRenamed();
      return ok;
    });
  return (
    <div className="detail-head">
      <PaneBack onClick={p.onBack} />
      <div className="grow">
        <h1 className="page-title" tabIndex={-1}>
          {p.renaming === 'project' ? (
            <EnvInlineInput
              label="Project name"
              value={p.projectName}
              className="title-edit"
              onSubmit={(name) => done(p.actions.renameProject(p.projectId, name))}
              onCancel={p.onRenamed}
            />
          ) : (
            <span className="dim" style={{ fontWeight: 500 }}>
              {p.projectName} /
            </span>
          )}{' '}
          {p.renaming === 'file' ? (
            <EnvInlineInput
              label="File name"
              value={p.fileName}
              className="title-edit"
              onSubmit={(name) => done(p.actions.renameFile(p.fileId, name))}
              onCancel={p.onRenamed}
            />
          ) : (
            p.fileName
          )}
        </h1>
        <p className="page-meta">
          {metaText(p.keys, p.changedAt)}
          {p.differ !== null && p.differ > 0 && (
            <>
              {' · '}
              <button className="differ" type="button" onClick={p.onDiffer}>
                {differLabel(p.differ)}
              </button>
            </>
          )}
        </p>
      </div>
      <button className="pill" type="button" onClick={() => p.actions.copyFile(p.fileId)}>
        <Icon name="copy" />
        Copy file
      </button>
      <button
        className="icon-btn"
        type="button"
        title="Save to disk"
        onClick={() => p.actions.saveToDisk(p.fileId)}
      >
        <Icon name="download" />
      </button>
      <button className="icon-btn" type="button" title="More" onClick={p.onMore}>
        <Icon name="more" />
      </button>
    </div>
  );
}
