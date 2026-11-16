import { useMemo, type MouseEvent } from 'react';
import { EnvHeader } from './EnvHeader';
import { EnvLines } from './EnvLines';
import {
  diffMarkers,
  exampleFile,
  exampleMissing,
  ghostKeys,
  siblingBase,
  type Mark,
} from './envMarkers';
import { changedAt, type EnvFileView, type EnvProjectView } from './envTree';
import { keyCount } from './envText';
import type { EnvActions } from './useEnvActions';
import type { EnvUi } from './useEnvUi';
import { useFileDrop } from './useFileDrop';

interface Props {
  project: EnvProjectView;
  view: EnvFileView;
  actions: EnvActions;
  ui: EnvUi;
  onMore: (e: MouseEvent<HTMLButtonElement>) => void;
  /** Phone: back to the list. */
  onBack: () => void;
}

const NO_MARKS: ReadonlyMap<string, Mark> = new Map();

/** The open file: header, its lines, the add row and the drop hint. */
export function EnvDetail({ project, view, actions, ui, onMore, onBack }: Props) {
  const fileId = view.file.id;
  const drop = useFileDrop((file) => void actions.dropOnFile(fileId, file));

  const check = useMemo(() => {
    const files = project.files.map((f) => ({
      id: f.file.id,
      name: f.file.name,
      entries: f.entries,
    }));
    const base = siblingBase(files, fileId);
    const example = exampleFile(files, fileId);
    const diff = base ? diffMarkers(view.entries, base.entries) : null;
    const lacking = ui.example && example ? exampleMissing(view.entries, example.entries) : [];
    return {
      differ: diff?.count ?? null,
      marks: ui.diff && diff ? diff.marks : NO_MARKS,
      ghosts: ghostKeys(ui.diff && diff ? diff.missing : [], lacking),
    };
  }, [project, view, fileId, ui.diff, ui.example]);

  return (
    <div className="pane-detail" {...drop.handlers}>
      <EnvHeader
        fileId={fileId}
        fileName={view.file.name}
        projectId={project.project.id}
        projectName={project.project.name}
        keys={keyCount(view.entries)}
        changedAt={changedAt(view)}
        differ={check.differ}
        renaming={ui.header}
        actions={actions}
        onRenamed={() => ui.setHeader(null)}
        onDiffer={ui.toggleDiff}
        onMore={onMore}
        onBack={onBack}
      />
      <EnvLines
        fileId={fileId}
        entries={view.entries}
        marks={check.marks}
        ghosts={check.ghosts}
        actions={actions}
        ui={ui}
      />
      <p className={`drop-hint${drop.over ? ' over' : ''}`}>
        Drop a .env file here or paste one anywhere on this page. Values are encrypted on this
        device before they&apos;re saved.
      </p>
    </div>
  );
}
