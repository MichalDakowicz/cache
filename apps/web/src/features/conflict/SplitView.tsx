import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Scroller } from '../../ui/Scroller';
import { SplitCell } from './SplitCell';
import { splitTitle } from './sheetText';
import type { SplitData } from './useSplit';
import '../../styles.conflict.css';
import '../../styles.narrow.conflict.css';

/** A grid has at most 1000 rows, so a long doc is laid out in runs that sit end to end. */
const RUN = 400;

interface Props {
  data: SplitData;
  /** The doc page's split (no frame, the page scrolls); the note sheet's scrolls inside itself. */
  page?: boolean;
  /** What stands above the title: the doc's back button and line. */
  top?: ReactNode;
}

/**
 * The note or doc split into two columns: this computer's text and the other device's, aligned
 * line for line, with the choice underneath. Changed lines are checkboxes.
 */
export function SplitView({ data, page = false, top }: Props) {
  const root = useRef<HTMLDivElement>(null);
  // On a phone one column shows at a time; the picks live in the rows, so both tabs share them.
  const [tab, setTab] = useState(0);
  const [shown, setShown] = useState(data.id);
  if (shown !== data.id) {
    // another conflict in the same view starts on this computer's version
    setShown(data.id);
    setTab(0);
  }
  const titleId = useId();
  // Focus stays where it was: a split that appears mid-typing must not turn the next keys into
  // shortcuts or answers to its boxes.
  useEffect(() => {
    // the first change that shows: on a phone the other column is display: none
    [...(root.current?.querySelectorAll<HTMLElement>('[role="checkbox"]') ?? [])]
      .find((box) => box.offsetParent !== null)
      ?.scrollIntoView({ block: 'center' });
    // once, when the split first shows
  }, []);

  const runs = Array.from({ length: Math.ceil(data.rows.length / RUN) || 1 }, (_, i) =>
    data.rows.slice(i * RUN, (i + 1) * RUN),
  );
  const columns = runs.map((rows, i) => (
    <div
      key={i}
      className={i === 0 ? 'split-cols' : 'split-cols more'}
      data-tab={tab}
      style={{ '--rows': rows.length + (i === 0 ? 1 : 0) } as CSSProperties}
    >
      {(['left', 'right'] as const).map((side) => (
        <div key={side} className="split-col">
          {i === 0 && (
            <p className="label split-head">
              {side === 'left' ? data.heads.mine : data.heads.other}
            </p>
          )}
          {rows.map((row, r) => (
            <SplitCell
              key={r}
              cell={row[side]}
              who={side === 'left' ? data.heads.mine : data.heads.other}
              off={row[side].pick !== null && data.excluded.has(row[side].pick)}
              onToggle={data.onToggle}
            />
          ))}
        </div>
      ))}
    </div>
  ));

  return (
    <div
      ref={root}
      className={page ? 'split-view split-page' : 'split-view'}
      role="group"
      aria-label={splitTitle}
    >
      {top}
      <h2 id={titleId}>{splitTitle}</h2>
      <p className="conflict-sub">{data.sub}</p>
      <div className="seg conflict-tabs" role="group" aria-labelledby={titleId}>
        {[data.heads.mine, data.heads.other].map((head, n) => (
          <button key={n} aria-pressed={tab === n} onClick={() => setTab(n)}>
            {head}
          </button>
        ))}
      </div>
      {page ? columns : <Scroller className="split-list">{columns}</Scroller>}
      <div className="split-acts">
        <button className="pill ghost" onClick={data.onKeepMine}>
          {data.keepMine}
        </button>
        <button className="pill ghost" onClick={data.onKeepOther}>
          {data.keepOther}
        </button>
        <button className="pill primary" onClick={data.onPrimary}>
          {data.primary}
        </button>
      </div>
    </div>
  );
}
