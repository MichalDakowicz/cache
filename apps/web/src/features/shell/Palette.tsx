import { Fragment, useEffect, useRef } from 'react';
import { PaletteLabel } from './PaletteLabel';
import '../search/search.css';
import { Icon } from '../../ui/Icon';
import { Scroller } from '../../ui/Scroller';
import type { FindScope } from '../find/findScope';
import { ScopeSeg } from '../workspaces/ScopeSeg';
import { usePalette } from './usePalette';
import type { ShellActions } from './useShellActions';

interface Props {
  open: boolean;
  onClose: () => void;
  actions: ShellActions;
  /** Set by Ctrl F inside a note or doc. */
  scope: FindScope | null;
  /** Escape or the scrim: closes and gives focus back to where it was. */
  onDismiss: () => void;
}

export function Palette({ open, onClose, actions, scope, onDismiss }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const p = usePalette(open, onClose, actions, input, scope, onDismiss);

  useEffect(() => {
    body.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' });
  }, [p.selected, p.entries]);

  return (
    <>
      <div className={`scrim${open ? ' show' : ''}`} onClick={onDismiss} />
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
        {(p.searchScope.multi || p.searchScope.inFolder) && (
          <div className="palette-scope">
            <ScopeSeg
              choice={p.searchScope.choice}
              onPick={p.searchScope.set}
              inFolder={p.searchScope.inFolder}
            />
          </div>
        )}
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
                    <PaletteLabel entry={entry} query={p.query} terms={p.terms} />
                  </span>
                  {(entry.hint || entry.place) && (
                    <span className="s">
                      {entry.hint}
                      {entry.place && <span className="wsl"> · {entry.place}</span>}
                    </span>
                  )}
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
          {p.note && <span className="offline">{p.note}</span>}
        </div>
      </div>
    </>
  );
}
