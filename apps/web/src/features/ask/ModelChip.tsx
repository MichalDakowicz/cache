import { useRef } from 'react';
import '../../styles.ask.pop.css';
import { toggleVaultPop, useVaultPop } from '../vault/vaultPopStore';
import type { ChatSettings } from './chatSettings';
import { selectModel } from './modelLimits';
import { ModelPop } from './ModelPop';
import { getModels } from './useModels';
import { usePullDone } from './usePull';

interface Props {
  value: ChatSettings;
  onChange: (next: ChatSettings) => void;
  offline: boolean;
}

/** The model in use and its context, as a pill in the Ask box; opens the model popover. */
export function ModelChip({ value, onChange, offline }: Props) {
  const button = useRef<HTMLButtonElement>(null);
  const pop = useVaultPop();

  const latest = useRef(value);
  latest.current = value;
  // a pulled model becomes this chat's model, also when the popover was closed meanwhile
  usePullDone((name) => onChange(selectModel(latest.current, name, getModels())));

  return (
    <>
      <button
        ref={button}
        className="model-chip"
        type="button"
        aria-haspopup="dialog"
        onClick={() => {
          if (button.current) {
            toggleVaultPop({ kind: 'model', purpose: 'draft', itemId: null }, button.current);
          }
        }}
      >
        <span className="dot" />
        {value.model} · {value.contextK}k{value.web && <span className="chip-flags">web</span>}
      </button>
      {pop?.kind === 'model' && pop.trigger === button.current && (
        <ModelPop pop={pop} value={value} onChange={onChange} offline={offline} />
      )}
    </>
  );
}
