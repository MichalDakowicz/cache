import { useRef } from 'react';
import '../../styles.ask.pop.css';
import { Icon } from '../../ui/Icon';
import { toggleVaultPop, useVaultPop } from '../vault/vaultPopStore';
import type { ChatSettings } from './chatSettings';
import { ModelPop } from './ModelPop';

interface Props {
  value: ChatSettings;
  onChange: (next: ChatSettings) => void;
  offline: boolean;
}

/** "qwen2.5:14b · 32k · reasoning high" next to Stop while a research runs; opens the model popover. */
export function ModelPill({ value, onChange, offline }: Props) {
  const button = useRef<HTMLButtonElement>(null);
  const pop = useVaultPop();
  const text = `${value.model} · ${value.contextK}k${
    value.think === 'off' ? '' : ` · reasoning ${value.think}`
  }`;
  return (
    <>
      <button
        ref={button}
        className="pill ghost"
        type="button"
        aria-haspopup="dialog"
        onClick={() => {
          if (button.current) {
            toggleVaultPop({ kind: 'model', purpose: 'draft', itemId: null }, button.current);
          }
        }}
      >
        <Icon name="settings" />
        {text}
      </button>
      {pop?.kind === 'model' && pop.trigger === button.current && (
        <ModelPop pop={pop} value={value} onChange={onChange} offline={offline} />
      )}
    </>
  );
}
