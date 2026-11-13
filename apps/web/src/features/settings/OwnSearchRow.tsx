import type { OwnView } from '../ai/ownStatus';
import { pullSearchModel } from '../ai/ownPull';
import { ownSearchHint } from './ownText';
import { Row } from './Row';

/** Search model: what meaning search offline needs, and how far getting it ready has come. */
export function OwnSearchRow({ view }: { view: OwnView }) {
  const hint = ownSearchHint(view);
  if (hint === null) return null;
  const pulling = view.state === 'pulling';
  const pct = view.progress?.kind === 'pull' ? view.progress.pct : 0;
  return (
    <Row title="Search model" hint={hint} className={pulling ? 'sub pulling' : 'sub'}>
      {view.state === 'nomodel' && (
        <button className="pill" type="button" onClick={pullSearchModel}>
          Pull
        </button>
      )}
      {pulling && (
        <span className="pull-bar">
          <i style={{ width: `${pct}%` }} />
        </span>
      )}
    </Row>
  );
}
