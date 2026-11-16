import { useRef } from 'react';
import '../../styles.ask.pop.css';
import { toggleVaultPop, useVaultPop } from '../vault/vaultPopStore';
import type { ChatSettings } from './chatSettings';
import { useLocalAi } from './localAi';
import { clampContext, selectModel } from './modelLimits';
import { ModelPop } from './ModelPop';
import { chipFlags, toolsFlag } from './toolText';
import { useToolServers } from './useToolServers';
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
  const servers = useToolServers();
  const ai = useLocalAi(offline, value.localModel);
  // web and tools cannot be used on this computer
  const flags = ai.local ? '' : chipFlags(value.web, toolsFlag(value.tools, servers));
  const here = ai.local ? ai.infos.find((m) => m.name === ai.model) : undefined;
  const model = ai.local && ai.model ? ai.model : value.model;
  const contextK = ai.local ? clampContext(value.contextK, here) : value.contextK;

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
        <span className="clip-text">
          {model} · {contextK}k
        </span>
        {flags && <span className="chip-flags">{flags}</span>}
      </button>
      {pop?.kind === 'model' && pop.trigger === button.current && (
        <ModelPop pop={pop} value={value} onChange={onChange} offline={offline} />
      )}
    </>
  );
}
