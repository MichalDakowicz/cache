import { useEffect, useRef } from 'react';
import { NoteIcon } from './noteIcons';
import type { Capture as CaptureState } from './useCapture';

export function Capture({ capture: c }: { capture: CaptureState }) {
  const root = useRef<HTMLDivElement>(null);
  const { open, finish } = c;

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (e.target instanceof Node && !root.current?.contains(e.target)) finish(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open, finish]);

  return (
    <div className={`capture${open ? ' open' : ''}`} ref={root}>
      <div className="capture-row">
        <input
          ref={c.titleRef}
          value={c.title}
          placeholder="Write it down…"
          aria-label="New note"
          onFocus={c.openBar}
          onChange={(e) => c.setTitle(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              c.bodyRef.current?.focus();
            }
          }}
        />
        <button className="icon-btn sm" title="Checklist" onClick={c.makeChecklist}>
          <NoteIcon name="list" />
        </button>
      </div>
      <div className="capture-extra" {...(open ? {} : ({ inert: '' } as object))}>
        <div>
          <div className="capture-body">
            <textarea
              ref={c.bodyRef}
              value={c.body}
              placeholder="Anything. Links, lists, a thought. Tags with #, mentions of other notes with [[."
              onChange={(e) => c.setBody(e.target.value)}
            />
          </div>
          <div className="capture-tools">
            <button
              className={`icon-btn sm${c.pinned ? ' on' : ''}`}
              title="Pin"
              aria-pressed={c.pinned}
              onClick={c.togglePin}
            >
              <NoteIcon name="pin" />
            </button>
            <button className="icon-btn sm" title="Tag" onClick={c.addTag}>
              <NoteIcon name="tag" />
            </button>
            <span className="grow" />
            <span className="capture-hint">Esc to save</span>
            <button className="pill" onClick={() => finish(true)}>
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
