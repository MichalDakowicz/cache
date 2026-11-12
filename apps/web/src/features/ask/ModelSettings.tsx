import type { AskThink, ChatModelInfo } from '@cache/core';
import type { ChatSettings } from './chatSettings';
import { contextOptions } from './modelLimits';

const THINK: { value: AskThink; label: string }[] = [
  { value: 'off', label: 'Off' },
  { value: 'low', label: 'Low' },
  { value: 'high', label: 'High' },
];

interface Props {
  value: ChatSettings;
  info: ChatModelInfo | undefined;
  onChange: (next: ChatSettings) => void;
}

/** Context and Reasoning of the chat; Reasoning is dimmed when the model cannot think. */
export function ModelSettings({ value, info, onChange }: Props) {
  const canThink = info?.thinking === true;
  const think = canThink ? value.think : 'off';
  return (
    <>
      <div className="pop-set">
        <span className="grow">Context</span>
        <div className="seg sm">
          {contextOptions(info).map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={value.contextK === k}
              onClick={() => onChange({ ...value, contextK: k })}
            >
              {k}k
            </button>
          ))}
        </div>
      </div>
      <div className="pop-set">
        <span className="grow">Reasoning</span>
        <div className="seg sm" aria-disabled={!canThink}>
          {THINK.map(({ value: v, label }) => (
            <button
              key={v}
              type="button"
              aria-pressed={think === v}
              tabIndex={canThink ? undefined : -1}
              onClick={() => canThink && onChange({ ...value, think: v })}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
    </>
  );
}
