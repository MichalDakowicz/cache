import { Fragment, useEffect, useRef } from 'react';
import { matchRange, type PaletteEntry } from '../../lib/palette';
import { snippetSegments } from '@cache/core';
import { hasHit, highlight } from '../search/highlight';
import '../search/search.css';
import { Icon } from '../../ui/Icon';
import { Scroller } from '../../ui/Scroller';
import { usePalette } from './usePalette';
import type { ShellActions } from './useShellActions';

interface Props {
  open: boolean;
  onClose: () => void;
  actions: ShellActions;
}

function Label({ entry, query, terms }: { entry: PaletteEntry; query: string; terms: string[] }) {
  if (entry.group === 'Ask') return <>{entry.label}</>;
  if (entry.group === 'Notes') {
    return (
      <>
        {highlight(entry.label, terms).map((s, i) =>
          s.hit ? <mark key={i}>{s.text}</mark> : s.text,
        )}
        {entry.snippet && !hasHit(entry.label, terms) && (
          <span className="s">
            {' — '}
            {snippetSegments(entry.snippet).map((s, i) =>
              s.hit ? <mark key={i}>{s.text}</mark> : s.text,
            )}
          </span>
        )}
      </>
    );
  }
  const range = matchRange(entry.label, query);
  if (!range) return <>{entry.label}</>;
  return (
    <>
      {entry.label.slice(0, range[0])}
      <mark>{entry.label.slice(range[0], range[1])}</mark>
      {entry.label.slice(range[1])}
    </>
  );
}

export function Palette({ open, onClose, actions }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const p = usePalette(open, onClose, actions, input);

  useEffect(() => {
    body.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' });
  }, [p.selected, p.entries]);

  return (
    <>
      <div className={`scrim${open ? ' show' : ''}`} onClick={onClose} />
      <div
        className={`palette${open ? ' show' : ''}`}
        role="dialog"
        aria-label="Search or ask"
        aria-hidden={!open}
        onKeyDown={p.onKeyDown}
      >
        <div className="palette-input">
          <Icon name="search" />
          <input
            ref={input}
            value={p.query}
            aria-label="Search"
            spellCheck={false}
            onChange={(e) => p.change(e.target.value)}
          />
          <kbd>Esc</kbd>
        </div>
        <Scroller className="palette-body">
          <div ref={body}>
            {p.entries.map((entry, i) => (
              <Fragment key={entry.id}>
                {entry.group !== p.entries[i - 1]?.group && <p className="label">{entry.group}</p>}
                <button
                  className="p-row"
                  tabIndex={-1}
                  aria-selected={i === p.selected ? 'true' : undefined}
                  onClick={() => p.choose(entry)}
                >
                  <Icon name={entry.icon} />
                  <span className="grow">
                    <Label entry={entry} query={p.query} terms={p.terms} />
                  </span>
                  {entry.hint && <span className="s">{entry.hint}</span>}
                  {entry.keys && <kbd>{entry.keys}</kbd>}
                </button>
              </Fragment>
            ))}
          </div>
        </Scroller>
        <div className="palette-foot">
          <span>↑↓ move</span>
          <span>Enter open</span>
          <span>Tab ask instead</span>
        </div>
      </div>
    </>
  );
}
