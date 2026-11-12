import type { ChatModelInfo } from '@cache/core';
import { modelRows } from './modelLimits';

interface Props {
  models: ChatModelInfo[];
  selected: string;
  onPick: (name: string) => void;
}

export function ModelList({ models, selected, onPick }: Props) {
  return (
    <>
      {modelRows(models, selected).map((row) => (
        <button
          key={row.name}
          className="p-row"
          type="button"
          role="radio"
          aria-checked={row.name === selected}
          onClick={() => onPick(row.name)}
        >
          <span className="radio" />
          <span className="grow">
            {row.name}
            {row.thinking && (
              <>
                {' '}
                <span className="s">reasoning</span>
              </>
            )}
          </span>
          {row.detail && <span className="s">{row.detail}</span>}
        </button>
      ))}
    </>
  );
}
